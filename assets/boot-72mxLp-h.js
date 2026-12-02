import "./modulepreload-polyfill-DaKOjhqt.js";
import { f as findProfileWithAgentStore, s as switchProfile, a as findProfileByAgentCode, b as addProfile, g as getOrCreateProfile, i as initStorage, d as dbNameForProfile, c as storage } from "./index-DKdvLXV1.js";
import { C as COLLECTIONS } from "./schema-PlTsvhTL.js";
function fromBase64(b64) {
  const bin = atob(String(b64 || ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function say(text) {
  const el = document.getElementById("msg");
  if (el) el.textContent = text;
}
window.addEventListener("message", async (event) => {
  const d = event.data || {};
  if (d.type !== "stall-boot") return;
  say("正在写入数据…");
  try {
    const pack = JSON.parse(fromBase64(d.pack));
    const seed = pack && pack.seed || {};
    const c = seed.collections || {};
    const agent = pack.agent || {};
    const agentStore = agent.parentStoreId ? (c.stores || []).find((s) => s.id === agent.parentStoreId) : null;
    if (agentStore) {
      agentStore.mine = false;
      agentStore.coManaged = false;
      agentStore.asAgent = true;
      agentStore.ownerAgentId = agent.id || "";
      agentStore.placeholder = false;
      agentStore.updatedAt = Date.now();
    }
    const profileName = agent.name ? agent.name + "的店" : "代理店铺";
    const parentId = String(agent.parentStoreId || agentStore && agentStore.id || "");
    try {
      const existing = await findProfileWithAgentStore({ code: agent.code, parentStoreId: parentId });
      if (existing) {
        switchProfile(existing.profileId);
        say("本机已有这家店和代理身份，直接进入…");
        if (event.source) event.source.postMessage({ type: "stall-boot-ok", code: agent.code || "" }, "*");
        return;
      }
    } catch (e) {
      console.warn("[boot] 查找已有代理配置档失败", e);
    }
    const oldPid = findProfileByAgentCode(agent.code, profileName);
    if (oldPid) {
      switchProfile(oldPid);
    } else {
      const newId = addProfile(profileName, { agentCode: agent.code });
      switchProfile(newId);
    }
    const cur = getOrCreateProfile();
    await initStorage({ dbName: dbNameForProfile(cur.id) });
    for (const name of COLLECTIONS) {
      if (Array.isArray(c[name])) await storage.write(name, c[name]);
    }
    if (seed.settings) await storage.write("settings", seed.settings);
    if (seed.meta) await storage.write("meta", seed.meta);
    say("写入完成，可以回代理页了");
    if (event.source) event.source.postMessage({ type: "stall-boot-ok", code: agent.code || "" }, "*");
  } catch (e) {
    say("写入失败：" + (e && e.message ? e.message : e));
    if (event.source) event.source.postMessage({ type: "stall-boot-error", message: String(e && e.message ? e.message : e) }, "*");
  }
});
try {
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ type: "stall-boot-ready" }, "*");
  }
} catch (e) {
}
