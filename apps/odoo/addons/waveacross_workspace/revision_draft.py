from psycopg2.errors import UniqueViolation

from odoo import api, fields, models
from odoo.exceptions import UserError

from .verification import CITATION_LABELS, revision


SECTIONS = (("finding", "判断", 1500), ("conditions", "适用条件", 300),
            ("next", "下一次验证", 300), ("change", "变更说明", 500))


def reviewed_changes(note, *, scope=False, supplement=False):
    """Resolve suggestions only while their reviewed source remains visible."""
    if supplement:
        # Additional records can complete a plan without contradicting it.
        # Leave the new finding to the reviewer.
        return {"finding": "", "change": note}
    if scope:
        return {"change": "补充测试条件：" + note,
                "next": "按原条件复测同一对象，记录两次测试的条件和结果。"}
    return {"finding": "原判断需限定适用范围。" + note, "change": "反例复核：" + note}


class RevisionDraft(models.Model):
    """Reviewers work against a specific approved citation, never a mutable topic head."""
    _name = "waveacross.revision.draft"
    _description = "Private research revision"
    _rec_name = "citation_id"

    citation_id = fields.Many2one("waveacross.verification", required=True, ondelete="cascade")
    basis = fields.Char(required=True)
    generation = fields.Integer(required=True, default=1)
    edits = fields.Json(required=True)
    _unique = models.Constraint("UNIQUE(citation_id)", "此引用已有草稿。")

    @api.model
    def _prepare(self, member, data, reports):
        """Called only with the current member's verified topic and live report projection."""
        checks = self.env["waveacross.verification"]
        checks._check_current(member)
        if not checks._may_review(member) or data["version"] != data["current_version"]:
            return {}
        kinds = {CITATION_LABELS[k] for k in ("challenge", "conditions", "context")}
        eligible = [r for r in reports if r["state"] == "accepted" and not r["mine"]
                    and r["quote"] and r["report"] in kinds]
        if not eligible:
            return {}
        drafts = {d.citation_id.id: d for d in self.sudo().search([
            ("citation_id", "in", [r["id"] for r in eligible]),
        ])}
        base = [member.organization_id.id, data["topic"], data["version"], data["at"],
                data["finding"], data["conditions"], data["next"], data["evidence"]]
        output = {}
        for report in eligible:
            ref = report["id"]
            draft = drafts.get(ref)
            scope = report["report"] == CITATION_LABELS["conditions"]
            inputs = [base, ref, report["quote"]["revision"], report["note"]]
            # Preserve existing challenge drafts and distinguish the new form.
            supplement = report["report"] == CITATION_LABELS["context"]
            if supplement:
                inputs.append("context")
            basis = revision(inputs + ["conditions"] if scope else inputs)
            saved = bool(draft and draft.basis == basis)
            suggestion = reviewed_changes(report["note"], scope=scope, supplement=supplement)
            edits = suggestion.copy() if scope else dict(suggestion, conditions=data["conditions"], next=data["next"])
            if saved:
                # A null is an approved live review and an empty string inherits
                # a source-bound field. Neither stores the original wording.
                edits.update({k: v for k, v in draft.edits.items() if v})
            output[ref] = {
                "saved": saved, "basis": basis, "token": revision([basis, draft.generation if draft else 0]),
                "suggestion": suggestion, "scope": scope,
                "can_complete": supplement,
                "complete": saved and draft.edits.get("plan_closed") is True,
                "sections": [(key, label, size, edits[key]) for key, label, size in SECTIONS if key in edits],
            }
        return output

    @api.model
    def _validated(self, member, data, values):
        org = member.organization_id
        org._lock()
        member.invalidate_recordset()
        reports = self.env["waveacross.verification"]._for_version(member, data["topic"], data["version"])
        ref = int(values.get("record_id", "0"))
        proposal = self._prepare(member, data, reports).get(ref)
        if not proposal or proposal["token"] != values.get("expected"):
            raise UserError("草稿、版本或引用已变化，请重新核对。")
        edits = {}
        if proposal["scope"] and ("finding" in values or "conditions" in values):
            raise UserError("补充条件时保留原判断和适用条件。")
        if values.get("complete"):
            if not proposal["can_complete"] or values["complete"] != "yes":
                raise UserError("只有复核通过的补充材料可用于确认验证完成。")
            if values.get("next", "").strip() not in ("", data["next"].strip()):
                raise UserError("已填写新的验证计划，请取消完成标记或清空计划。")
            edits["plan_closed"] = True
        for key, label, size, _ in proposal["sections"]:
            if key == "next" and edits.get("plan_closed"):
                continue
            text = values.get(key, "").strip()
            if not 0 < len(text) <= size:
                raise UserError(f"请填写{label}，最多 {size} 字。")
            edits[key] = text
        ledger = self.env["waveacross.publication"].sudo()
        head = ledger.search([("organization_id", "=", org.id), ("topic", "=", data["topic"]),
                              ("current", "=", True)], limit=1)
        if head and (head.withdrawn or head.version != data["version"]):
            raise UserError("判断已有新版，请在最新版本上修订。")
        base = head.scope_base_id or head
        for key, text in edits.items():
            if proposal["suggestion"].get(key) == text:
                edits[key] = None
            elif key in ("conditions", "next"):
                owner = base if key == "conditions" else head
                if owner and owner.payload.get(key) == "" and data[key] == text:
                    edits[key] = ""
        draft = self.sudo().search([("citation_id", "=", ref)])
        return ref, draft, proposal, edits

    @api.model
    def _publish(self, member, data, values):
        ref, draft, proposal, edits = self._validated(member, data, values)
        if not proposal["saved"] or draft.edits != edits or values.get("confirm_publish") != "yes":
            raise UserError("请先保存修改，核对后再确认发布。")
        return self.env["waveacross.publication"].sudo()._advance(member, data, draft.citation_id, edits)

    @api.model
    def _save(self, member, data, values):
        ref, draft, proposal, edits = self._validated(member, data, values)
        org = member.organization_id
        changes = {"basis": proposal["basis"], "edits": edits}
        if draft:
            draft.write(dict(changes, generation=draft.generation + 1))
        else:
            try:
                with self.env.cr.savepoint():
                    self.sudo().create(dict(changes, citation_id=ref))
            except UniqueViolation as exc:
                raise UserError("已有人保存草稿，请刷新后继续。") from exc
        org._log(self.env.user, "保存议题修订草稿", member, f"{data['topic']} v{data['version']} · #{ref}")
        return ref
