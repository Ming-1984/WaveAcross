import { registry } from "@web/core/registry";
import { Interaction } from "@web/public/interaction";

// Odoo validates the saved revision again on POST, including without JavaScript.
class RevisionForm extends Interaction {
    static selector = "form.wa-revision";
    dynamicContent = {
        textarea: { "t-on-input": this.updateStatus },
        "input[name=complete]": { "t-on-change": this.updateStatus },
    };

    start() {
        this.updateStatus();
    }

    updateStatus() {
        const complete = this.el.elements.namedItem("complete");
        if (complete) {
            const next = this.el.elements.namedItem("next");
            next.disabled = complete.checked;
            next.required = !complete.checked;
            const label = next.closest("label");
            label.classList.toggle("d-block", !complete.checked);
            label.hidden = complete.checked;
        }
        const publish = this.el.querySelector(".wa-publish");
        const saved = this.el.querySelector(".wa-saved");
        if (!saved) return;
        const dirty = (complete && complete.checked !== complete.defaultChecked)
            || [...this.el.querySelectorAll("textarea:enabled")].some(el => el.value !== el.defaultValue);
        if (publish && dirty) {
            publish.open = false;
            publish.querySelector("input").checked = false;
        }
        if (publish) publish.hidden = dirty;
        saved.hidden = dirty;
        this.el.querySelector(".wa-unsaved").hidden = !dirty;
    }
}

registry.category("public.interactions").add("waveacross.revision", RevisionForm);
