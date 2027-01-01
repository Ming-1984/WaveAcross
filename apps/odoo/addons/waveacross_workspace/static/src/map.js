/* The atlas receives only the current user's organization directories. */
const mapRegion = document.getElementById("governed-atlas");
const groups = JSON.parse(mapRegion.dataset.groups);
const selected = mapRegion.dataset.org;
const nativeGroups = new Set(groups.filter(group => group.native).map(group => group.id));
window.memberUsesCatalog = scope => !nativeGroups.has(orgKey(scope));
const allowed = new Set(groups.map(group => group.id));
const atlas = document.getElementById("atlas");
const notice = document.getElementById("atlas-status");
const target = new URL(location.href).searchParams;
let requested = ["meeting", "recording", "call", "message"].find(key => target.get(key));
let catalogReady = false;
let sharedReady = false;
let callsReady = false;
let disconnected = false;
let findingPages = new Map();
const updatesButton = document.getElementById("wa-updates-entry");
const updatesDialog = document.getElementById("atlas-updates");
let orgUpdates = new Map();

function renderUpdates() {
    const focused = updatesDialog.contains(document.activeElement) && document.activeElement.getAttribute("href");
    const list = updatesDialog.querySelector("[data-org-updates]");
    const sections = [];
    for (const group of groups) {
        const links = orgUpdates.get(group.id);
        if (!links) continue;
        const section = document.createElement("section");
        const heading = document.createElement("h3");
        heading.className = "h6 mb-1";
        heading.textContent = group.name;
        section.append(heading);
        for (const [href, item] of links) {
            const link = document.createElement("a");
            link.className = "d-block py-2";
            link.href = href;
            link.textContent = item.labels.join("，");
            if (item.detail) {
                const detail = document.createElement("small");
                detail.className = "d-block text-muted";
                detail.textContent = item.detail;
                link.append(detail);
            }
            section.append(link);
        }
        sections.push(section);
    }
    list.replaceChildren(...sections);
    if (focused) {
        const next = Array.from(updatesDialog.querySelectorAll("a")).find(link => link.getAttribute("href") === focused);
        (next || updatesDialog.querySelector("button")).focus({preventScroll:true});
    }
}

updatesButton?.addEventListener("click", () => {
    if (!orgUpdates.size || !updatesDialog) return;
    renderUpdates();
    updatesDialog.showModal();
});
updatesDialog?.addEventListener("close", () => {
    if (!updatesDialog.open) updatesDialog.querySelector("[data-org-updates]").replaceChildren();
});

function showWorkspaceNotice(results) {
    if (!updatesButton || !updatesDialog) return;
    const links = [
        {anchor:"contact-inbox", label:" 个交流邀请待回应", count:item => item.contact?.incoming || 0},
        {anchor:"challenge-inbox", label:" 条新反例", count:item => item.challenges?.length || 0},
        {anchor:"challenge-inbox", label:" 条条件差异", count:item => item.comparisons?.length || 0},
        {anchor:"contribution-inbox", label:" 项提交已被新版采用", count:item => item.contribution ? 1 : 0},
        {anchor:"suggested-evidence", label:" 条相关资料待核对", field:"reviewCount"},
        {anchor:"new-recordings", label:" 条新纪要", field:"newRecordings", detail:"仅自己可见"},
    ];
    orgUpdates = new Map();
    const labels = [];
    let total = 0;
    for (const link of links) {
        let count = 0;
        for (const pages of results) {
            const n = link.count ? pages.reduce((sum, page) =>
                sum + page.items.reduce((v, item) => v + link.count(item), 0), 0) : pages[0][link.field];
            if (!n) continue;
            const org = pages[0].org;
            const dest = "/my/waveacross/workspace?org=" + encodeURIComponent(org) + "#" + link.anchor;
            if (!orgUpdates.has(org)) orgUpdates.set(org, new Map());
            const entries = orgUpdates.get(org);
            const topics = link.anchor === "contact-inbox" ? pages.flatMap(page => page.items.filter(item => item.contact?.incoming)) : [];
            if (topics.length === 1 && topics[0].incoming_href) {
                entries.set(topics[0].incoming_href, {labels: [n + link.label], detail: topics[0].title});
            } else if (link.field === "reviewCount" && pages[0].reviewSuggestions.every(ref => ref.original && ref.title)) {
                for (const ref of pages[0].reviewSuggestions) {
                    const reason = ref.watching ? "关注的版本" : "我的验证";
                    entries.set(ref.original, {labels: [ref.title + " · 核对原文"], detail: [reason, "v" + ref.version, ref.reviewLabel, ref.when].filter(Boolean).join(" · ")});
                }
            } else {
                if (!entries.has(dest)) entries.set(dest, {labels: [], detail: link.detail});
                entries.get(dest).labels.push(n + link.label);
            }
            count += n;
        }
        if (count) labels.push(count + link.label);
        total += count;
    }
    const returnFocus = !total && (updatesDialog.open || updatesButton === document.activeElement);
    updatesButton.hidden = !total;
    updatesButton.querySelector("[data-count]").textContent = String(total);
    updatesButton.setAttribute("aria-label", ["组织动态", ...labels].join("，"));
    if (updatesDialog.open && total) renderUpdates();
    if (!total) {
        updatesDialog.close();
        updatesDialog.querySelector("[data-org-updates]").replaceChildren();
        if (returnFocus) document.querySelector(".wa-workspace-entry")?.focus({preventScroll:true});
    }
}
window.memberOrganizations = groups;
window.memberMapOrganization = groups.find(g => g.id === selected)?.name || "组织地图";
window.memberMapFindingsReady = groups.length === 0;
window.memberMapCalls = [];
window.memberCallReminders = [];
window.memberMapMessages = [];
window.memberMapFindings = [];
window.memberDueTopics = new Set();
window.memberChallengeEvents = new Map();

// The host covers the download; the embedded map reports progress once its UI mounts.
let openingTimer;
let recoveryTimer;
let waitingForFrame=false;
function finishOpening(){
    if (!waitingForFrame) return;
    waitingForFrame=false;
    clearTimeout(openingTimer);
    clearTimeout(recoveryTimer);
    atlas.removeAttribute("aria-busy");
    showNotice("");
}
window.memberMapMounted = function(frame){
    if (frame === atlas?.contentWindow) finishOpening();
};
function orgKey(scope) {
    const key = scope?.startsWith("group:") ? scope.slice(6) : selected;
    if (!allowed.has(key)) throw new Error("此组织不在当前地图范围内。");
    return key;
}
function showNotice(message) {
    notice.textContent = message;
    notice.hidden = !message;
}
function disconnect(accessChanged = false) {
    if (disconnected) return;
    finishOpening();
    disconnected = true;
    window.memberPiModel?.forget();
    document.getElementById("atlas-contacts")?.close();
    allowed.clear();
    findingPages.clear();
    showWorkspaceNotice([]);
    groups.length = 0;
    mapRegion.removeAttribute("data-groups");
    mapRegion.removeAttribute("data-org");
    window.memberMapFindingsReady = false;
    window.memberMapOrganization = "";
    window.memberMapCalls = [];
    window.memberCallReminders = [];
    window.memberMapMessages = [];
    window.memberMapFindings = [];
    window.memberDueTopics.clear();
    window.memberChallengeEvents.clear();
    atlas?.remove();
    const picker = document.getElementById("org-selector");
    if (picker) {
        picker.replaceChildren();
        picker.disabled = true;
    }
    showNotice(accessChanged ? "组织范围或登录状态已变化。请重新打开组织地图。" : "暂时无法读取组织资料，请重试。");
    const link = document.createElement("a");
    link.href = accessChanged ? "/my/waveacross/map" : location.pathname + location.search;
    link.textContent = accessChanged ? "重新进入" : "重试";
    notice.append(" ", link);
}
async function get(org, resource, query, previous, signal) {
    const timeout = AbortSignal.timeout(15000);
    const response = await fetch("/my/waveacross/map/" + org + "/" + resource + query, {
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout, credentials: "same-origin", cache: "no-store", redirect: "manual",
        headers: previous?.tag ? {"If-None-Match": previous.tag} : {},
    });
    if (disconnected) throw new Error("地图会话已结束。");
    if (response.status === 304 && previous?.tag) return previous;
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
        if (response.type === "opaqueredirect" || [401,403,404].includes(response.status)) disconnect(true);
        if (resource === "evidence") await checkPersonalPolicy(response, signal);
        throw new Error("组织资料暂不可读。");
    }
    const data = await response.json();
    if (disconnected) throw new Error("地图会话已结束。");
    if (resource === "findings") {
        const reviews = data.reviewSuggestions || [];
        return {org, reviewCount: reviews.length, reviewSuggestions: reviews, newRecordings: data.newRecordings || 0,
                tag: response.headers.get("etag"), next: data.next, messageRevision:data.messageRevision || '',
                closedCalls: data.closedCalls || 0,
                reminders: (data.meetingReminders || []).map(row => ({...row, scope: "group:" + org})),
                calls: (data.calls || []).map(row => ({...row, scope:'group:' + org})),
                items: data.items.map(item => ({...item, canFollowRevision: !!data.revisionReminders, scope: "group:" + org}))};
    }
    return data;
}
window.memberMapRequest = async function(path, payload, scope) {
    if (disconnected || payload) throw new Error("地图仅显示组织共享的内容。");
    const org = orgKey(scope);
    const url = new URL(path, location.origin);
    if (url.origin !== location.origin || url.pathname !== "/api/meetings") throw new Error("此地图仅供查阅。");
    try {
        return await get(org, "meetings", url.search);
    } catch (error) {
        // Remove the old view when a session redirect or network failure prevents revalidation.
        disconnect();
        throw error;
    }
};
function openRequestedMeeting() {
    if (!requested || !catalogReady || disconnected) return;
    if ((["recording", "message"].includes(requested) && !sharedReady) || (requested === "call" && !callsReady)) return;
    const frame = atlas.contentWindow;
    const value = target.get(requested);
    const kind = requested;
    requested = null;
    if (kind === "message") {
        if (!/^[1-9]\d{0,9}$/.test(value) || !frame.openAtlasItem("room-note:" + value, undefined, undefined, true)) {
            showNotice("这条消息已撤下或不在当前地图范围内。");
        }
        return;
    }
    const prefix = kind === "meeting" ? "org-meeting" : kind;
    const id = /^[1-9]\d{0,9}$/.test(value) ? prefix + "-" + value : "";
    if (id && frame.getMeeting(id)) frame.selectMeeting(id, true, true);
    else showNotice(kind === "recording" ? "这份纪要已撤下或不在当前地图范围内。" : "这场会议已撤下或不在当前地图范围内。");
}
window.memberMapReady = function(frame) {
    if (frame !== atlas?.contentWindow) return;
    catalogReady = true;
    openRequestedMeeting();
};
window.openMemberTopic = function(topic, scope, version, meeting) {
    const org = orgKey(scope);
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(topic)) return;
    const params = new URLSearchParams();
    if (Number.isSafeInteger(version) && version > 0) params.set("version", version);
    if (Number.isSafeInteger(meeting) && meeting > 0) params.set("meeting", meeting);
    location.assign("/my/waveacross/research/" + org + "/" + topic + (params.size ? "?" + params : ""));
};
window.joinOrganizationCall = function(id, scope) {
    if (disconnected || !window.memberMapCalls.some(c => c.id === id && c.scope === scope && !c.ended)) return;
    orgKey(scope);
    const form = document.createElement('form');
    form.action = '/my/waveacross/calls/' + id + '/action';
    form.method = 'post';
    for (const [name,value] of Object.entries({csrf_token:mapRegion.dataset.csrf,action:'join'})) {
        const field = document.createElement('input');
        field.type = 'hidden';
        field.name = name;
        field.value = value;
        form.append(field);
    }
    document.body.append(form);
    form.submit();
    form.remove();
};
window.showMemberRoom = function(scope) {
    const org = scope?.startsWith("group:") ? orgKey(scope) : selected;
    location.assign("/my/waveacross/research" + (org ? "?org=" + org : ""));
};
window.manageMemberGroups = () => location.assign("/my/waveacross");
document.getElementById("org-selector")?.addEventListener("change", event => {
    const next = event.target.value;
    // History restores form values. Keep this document's label with its authorized data.
    event.target.value = selected;
    location.assign("/my/waveacross/map" + (next ? "?org=" + encodeURIComponent(next) : ""));
});
async function sharedMessages(org, snapshot, previous, retry = true) {
    const revision = snapshot.messageRevision;
    if (!revision) return [];
    const [generation, until] = revision.split(':');
    if (!generation || !/^\d+$/.test(until)) throw new Error("消息版本无效。");
    const reuse = previous?.messageRevision?.split(':')[0] === generation;
    if (!reuse && previous?.messages?.length && previous.messageRevision.length <= 2048) {
        const delta = await get(org, 'changes', '?previous=' + encodeURIComponent(previous.messageRevision));
        if (!delta.reset) {
            // A later edit may already be reflected in the response. Revalidate
            // the other member data on the next poll without discarding this newer list.
            if (delta.revision !== revision) {
                snapshot.messageRevision = delta.revision;
                snapshot.tag = null;
            }
            const updates = new Map(delta.items.map(row => [row.id, {...row, scope:'group:' + org}]));
            const rows = previous.messages.map(row => {
                const replacement = updates.get(row.id);
                if (!replacement) return row;
                updates.delete(row.id);
                return replacement;
            });
            if (updates.size) {
                rows.push(...updates.values());
                rows.sort((a,b) => a.id - b.id);
            }
            return rows;
        }
    }
    const rows = reuse && previous.messages ? previous.messages.slice() : [];
    let after = rows.at(-1)?.id || 0;
    do {
        const page = await get(org, 'messages', '?after=' + after + '&until=' + until + '&limit=1000');
        if (page.revision.split(':')[0] !== generation) {
            // Never combine two generations. Restart a cold read once, then
            // let the next poll recover if the source is still changing.
            if (!retry || !page.revision) return null;
            snapshot.messageRevision = page.revision;
            snapshot.tag = null;
            return sharedMessages(org, snapshot, previous, false);
        }
        for (const item of page.items) rows.push({...item, scope:'group:' + org});
        if (page.next && page.next <= after) throw new Error("消息分页状态无效。");
        after = page.next;
    } while (after);
    return rows;
}
// Closed rooms are immutable. Poll only their count and the short list of live rooms.
async function pastCalls(org, count, previous) {
    if (!count) return [];
    if (previous?.closedCalls === count && previous.history) return previous.history;
    const rows = [];
    let before = 0;
    do {
        const page = await get(org, nativeGroups.has(org) ? 'meetings' : 'calls', '?history=1&limit=200&after=' + before);
        for (const row of page.items) rows.push({...row, scope:'group:' + org});
        if (page.next && before && page.next >= before) throw new Error("通话分页状态无效。");
        before = page.next;
    } while (before);
    return rows;
}
let refreshRevision = 0;
async function refreshContext() {
    if (disconnected || document.hidden) return;
    const revision = ++refreshRevision;
    try {
        const checked = new Map();
        const results = await Promise.all(groups.map(async group => {
            const pages = [];
            let after = "";
            do {
                const key = group.id + "/" + after;
                const query = after ? "?after=" + encodeURIComponent(after) : "";
                const previous = findingPages.get(key);
                const page = await get(group.id, "findings", query, previous);
                if (!after && !page.history) {
                    const rows = await pastCalls(group.id, page.closedCalls, previous);
                    if (rows.length === page.closedCalls) page.history = rows;
                    else page.tag = null; // A room closed mid-read. Revalidate the list on the next tick.
                }
                if (!after && !page.messages) {
                    const received = previous?.messages && previous.messageRevision === page.messageRevision ? previous.messages :
                        await sharedMessages(group.id, page, previous);
                    // An edit during pagination invalidates the snapshot. Drop it and refetch next poll.
                    if (received === null) page.tag = null;
                    else page.messages = received;
                }
                checked.set(key, page);
                pages.push(page);
                if (page.next && page.next <= after) throw new Error("分页状态无效。");
                after = page.next;
            } while (after);
            return pages;
        }));
        if (disconnected || revision !== refreshRevision) return;
        // The directory validator does not cover every reviewed quote.
        atlas?.contentWindow?.WaveMemberPi?.recheck();
        if (document.getElementById("atlas-contacts")?.open) mapRegion.dispatchEvent(new Event("waveacross:contacts"));
        if (checked.size === findingPages.size && [...checked].every(([key,page]) => page === findingPages.get(key))) return;
        findingPages = checked;
        showWorkspaceNotice(results);
        window.memberMapFindingsReady = true;
        // A suggested match is not a citation. Keep it separate from reviewed
        // origins and avoid mutating cached pages reused after a 304.
        window.memberMapFindings = results.flatMap(pages => {
            const refs = pages[0].reviewSuggestions;
            const items = pages.flatMap(page => page.items);
            if (!refs.length) return items;
            return items.map(item => {
                const pending = refs.filter(ref => ref.topic === item.topic && ref.version === item.version);
                return pending.length ? {...item, pending} : item;
            });
        });
        window.memberChallengeEvents.clear();
        for (const item of window.memberMapFindings) {
            for (const list of ["challenges", "comparisons"]) {
                for (const ref of item[list] || []) {
                    const key = item.scope + "/" + (ref.call ? "call-" + ref.call : "source-" + ref.source);
                    if (list === "challenges" || !window.memberChallengeEvents.has(key)) {
                        window.memberChallengeEvents.set(key, {...ref, comparison:list === "comparisons"});
                    }
                }
            }
        }
        window.memberMapCalls = results.flatMap(([first]) => first.calls.concat(first.history || []));
        window.memberCallReminders = results.flatMap(([first]) => first.reminders);
        window.memberMapMessages = results.flatMap(pages => pages[0].messages || []);
        window.memberDueTopics = new Set(window.memberMapFindings.filter(item => item.followup?.ready)
            .map(item => item.scope + '/' + item.topic));
        for (const row of window.memberCallReminders) {
            if (row.followup.ready) window.memberDueTopics.add(row.scope + (row.recordingId ? '/recording:' + row.recordingId : '/call:' + row.callId));
        }
        atlas?.contentWindow?.memberContextChanged?.();
        sharedReady = results.every(([first]) => Array.isArray(first.messages));
        callsReady = results.every(([first]) => Array.isArray(first.history));
        openRequestedMeeting();
    } catch { disconnect(); }
}
// A credential belongs to one open, single-organization page. It is never
// handed to the iframe, Pi's transcript, a URL, or the regular map reads.
const modelDialog = groups.length === 1 && window.isSecureContext && document.getElementById("atlas-model");
const localPi = mapRegion.dataset.pi === "1";
async function checkPersonalPolicy(response, signal) {
    if (response.status !== 409 || !window.memberPiModel?.personal) return;
    const error = await response.json().catch(() => null);
    if (error?.state !== "off" || signal?.aborted || disconnected) return;
    window.memberPiModel.forget();
    delete window.memberPiModel;
    if (!localPi) delete window.askMemberPi;
    atlas.contentWindow?.WaveMemberPi?.modelChanged(true);
}
const provider = () => window.memberPiModel?.personal ? {provider:"deepseek"} : {};
window.readMemberEvidence = (scope, {target, version, event}, signal) =>
    get(orgKey(scope), "evidence", "?" + new URLSearchParams({target, version, event, ...provider()}), null, signal);
if (localPi || modelDialog) {
    let credential = "";
    if (modelDialog) {
        const input = modelDialog.querySelector("input");
        const setup = modelDialog.querySelector("[data-setup]");
        const forget = modelDialog.querySelector("[data-forget]");
        function close() {
            input.value = "";
            input.setCustomValidity("");
            modelDialog.close();
        }
        function change(value) {
            credential = value;
            close();
            atlas.contentWindow?.WaveMemberPi?.modelChanged();
        }
        modelDialog.querySelector(".btn-close").onclick = close;
        modelDialog.addEventListener("cancel", close);
        input.oninput = () => input.setCustomValidity("");
        modelDialog.querySelector("form").onsubmit = event => {
            event.preventDefault();
            if (disconnected || credential || !modelDialog.open) return;
            if (!/^[A-Za-z0-9._-]{12,256}$/.test(input.value.trim())) {
                input.setCustomValidity("请检查密钥格式。");
                input.reportValidity();
                return;
            }
            change(input.value.trim());
        };
        forget.onclick = () => change("");
        window.memberPiModel = {
            get personal() { return Boolean(credential); },
            get available() { return localPi || Boolean(credential); },
            open() {
                if (disconnected) return;
                setup.hidden = Boolean(credential);
                forget.hidden = !credential;
                input.disabled = Boolean(credential);
                modelDialog.showModal();
                if (credential) forget.focus({preventScroll: true});
            },
            forget() { credential = ""; close(); },
        };
        window.addEventListener("pagehide", window.memberPiModel.forget);
    }
    // Progress frames carry counts only. A cut-off stream cannot select a topic.
    async function readResolution(body, progress) {
        const reader = body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        try {
            while (true) {
                const {done, value} = await reader.read();
                if (done) throw new Error("议题查询未完成");
                buffer += value;
                const lines = buffer.split("\n");
                buffer = lines.pop();
                for (const line of lines) {
                    const step = JSON.parse(line);
                    if (Object.hasOwn(step, "key") || step.state === "timeout") return step;
                    if (!(Number.isInteger(step.done) && Number.isInteger(step.total)
                            && step.done > 0 && step.done < step.total)) throw new Error("无法核对议题");
                    progress(step.done, step.total);
                }
            }
        } finally {
            reader.cancel().catch(() => {});
        }
    }
    window.askMemberPi = async function(scope, action, values, signal, progress) {
        const org = orgKey(scope);
        if (action === "resolve" && progress && window.TextDecoderStream) values = {...values, progress:"1"};
        const headers = {};
        if (credential && action === "stream") {
            headers["X-WaveAcross-Model-Key"] = credential;
            values = {...values, prompts:JSON.stringify(JSON.parse(values.prompts).slice(-1))};
        }
        const response = await fetch("/my/waveacross/map/" + org + "/pi/" + action, {
            method: "POST", headers, body: new URLSearchParams({...values, ...provider(), csrf_token: mapRegion.dataset.csrf}),
            mode: "same-origin", redirect: "manual", cache: "no-store",
            signal: AbortSignal.any([signal, AbortSignal.timeout(65000)]),
        });
        if (response.type === "opaqueredirect" || [401,403,404].includes(response.status)) disconnect(true);
        if (response.status === 409) await checkPersonalPolicy(response, signal);
        if (!disconnected && action === "resolve" && response.status === 504) return {state:"timeout"};
        if (!disconnected && action === "stream") {
            if (response.status === 422) throw new DOMException("检查密钥或余额", "ModelAccountError");
            if (response.status === 429) throw new DOMException("稍后重试", "ModelRateError");
            if (response.status === 504) throw new DOMException("模型响应超时", "TimeoutError");
            if ([502,503].includes(response.status)) throw new DOMException("模型暂时不可用", "NetworkError");
        }
        if (disconnected || !response.ok) throw new Error("资料或权限已变化，重新查询。");
        if (action === "resolve" && response.headers.get("content-type")?.startsWith("application/x-ndjson")) {
            return readResolution(response.body, progress);
        }
        if (action === "stream") {
            if (!response.headers.get("content-type")?.startsWith("text/event-stream")) throw new Error("模型未返回事件流。");
            return response;
        }
        return response.json();
    };
}
if (mapRegion.dataset.match === "1") {
    window.matchMemberTopic = async function(scope, question) {
        const org = orgKey(scope);
        if (disconnected || !window.memberMapFindings.some(item => item.scope === scope)) {
            throw new Error("组织范围已变更。");
        }
        const body = new URLSearchParams({csrf_token:mapRegion.dataset.csrf, question});
        const response = await fetch("/my/waveacross/map/" + org + "/match", {
            method:"POST", body, redirect:"manual", cache:"no-store", signal:AbortSignal.timeout(48000),
        });
        if (response.type === "opaqueredirect" || [401,403,404].includes(response.status)) disconnect(true);
        if (disconnected || (!response.ok && response.status !== 409)) throw new Error("匹配暂不可用。");
        const result = await response.json();
        await refreshContext();
        if (disconnected) throw new Error("组织范围已变更。");
        return result;
    };
}
window.setMemberFollowup = async function(scope, topic, version, action) {
    const org = orgKey(scope);
    if (disconnected || !window.memberMapFindings.some(item =>
        item.scope === scope && item.topic === topic && item.version === version)) {
        throw new Error("议题已变化，请重新打开。");
    }
    await saveReminder('/my/waveacross/research/'+org+'/'+encodeURIComponent(topic)+'/followup', {version, action});
};
window.readCallCards = async function(scope, room, count) {
    const org = orgKey(scope);
    const cards = [];
    let before = 0;
    do {
        const query = room ? '?room=' + room : '?after=' + (before || '');
        const page = await get(org, 'call-cards', query);
        for (const item of page.items) cards.push({...item, scope});
        if (page.next && (room || (before && page.next >= before))) throw new Error("会议分页状态无效。");
        before = page.next;
    } while (before && cards.length <= count);
    return cards;
};
window.setCallFollowup = async function(scope, id, version, action) {
    const org = orgKey(scope);
    if (disconnected || !Number.isSafeInteger(id) || !window.memberMapCalls.some(row =>
        row.ended && row.id === id && row.scope === scope)) throw new Error("会议已变化。");
    await saveReminder('/my/waveacross/calls/'+id+'/action', {org, version, action});
};
window.setRecordingFollowup = async function(scope, id, edit, action) {
    const org = orgKey(scope);
    if (disconnected || !Number.isSafeInteger(id) || !window.memberMapMessages.some(row =>
        row.recording && row.id === id && row.scope === scope && row.edit === edit)) {
        throw new Error("纪要已变化，请重新打开。");
    }
    await saveReminder('/my/waveacross/recordings/'+id, {org, edit, action});
};
async function saveReminder(url, values) {
    const body = new URLSearchParams({csrf_token: mapRegion.dataset.csrf, ...values, response: 'json'});
    const response = await fetch(url,
        {method:'POST', body, redirect:'error', mode:'same-origin', signal:AbortSignal.timeout(12000)});
    if (response.status === 404 || response.status === 409) {
        await refreshContext();
        throw new Error("内容已变化。");
    }
    if (!response.ok || !(await response.json()).saved) throw new Error("请刷新后检查提醒。");
    await refreshContext();
}
if (atlas) {
    waitingForFrame=true;
    atlas.setAttribute("aria-busy","true");
    openingTimer=setTimeout(()=>showNotice("正在打开会议地图…"),600);
    recoveryTimer=setTimeout(()=>{
        showNotice("会议地图打开时间较长。");
        const retry=document.createElement("a");
        retry.href=location.href;
        retry.textContent="重新打开";
        notice.append(" ",retry);
    },12000);
    atlas.src = "/my/waveacross/atlas" + (selected ? "?org=" + selected : "") + "#map";
    // Coalesce bursts and retain a trailing read if a commit arrives mid-request.
    // Polling remains the fallback for disconnected sockets and time-based reminders.
    let refreshing = false, dirty = false, timer;
    const refresh = async () => {
        if (disconnected || document.hidden) return;
        if (refreshing) { dirty = true; return; }
        refreshing = true;
        try {
            do {
                dirty = false;
                await refreshContext();
            } while (dirty && !disconnected && !document.hidden);
        } finally { refreshing = false; }
    };
    mapRegion.addEventListener("waveacross:refresh", () => {
        if (timer || disconnected || document.hidden) return;
        timer = setTimeout(() => {
            timer = null;
            if (document.hidden || disconnected) return;
            const frame = atlas.contentWindow;
            frame?.syncCallCards?.("invalidate");
            frame?.recheckBriefOnOpen?.(true);
            refresh();
        }, 120);
    });
    refresh();
    setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", () => {
        // A directory request started before suspension cannot resume a Pi conversation.
        if (document.hidden) refreshRevision++;
        else refresh();
    });
    window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
}
