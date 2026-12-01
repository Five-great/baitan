import "./modulepreload-polyfill-DaKOjhqt.js";
import { r as ref, w as watch, o as onMounted, p as onBeforeUnmount, b as openBlock, c as createElementBlock, d as createBaseVNode, q as createVNode, f as createTextVNode, t as toDisplayString, h as normalizeClass, j as createStaticVNode, F as Fragment, e as renderList, n as normalizeStyle, i as createCommentVNode, s as withDirectives, v as vModelText, g as withModifiers, x as nextTick, l as computed, m as createApp } from "./runtime-dom.esm-bundler-opgYjLaP.js";
import { _ as _export_sfc, I as IMP_COLS, a as _sfc_main$1, B as BrandMark, r as readTableFile, d as detectMap, t as templateCSV, S as STYLE, b as buildXlsx, p as parseCSV, c as buildRows } from "./xlsx-lite-vr9QMcYt.js";
const _hoisted_1 = { class: "bulk-page" };
const _hoisted_2 = { class: "bulk-top" };
const _hoisted_3 = {
  class: "back-link",
  href: "./",
  "aria-label": "返回账本"
};
const _hoisted_4 = { class: "top-title" };
const _hoisted_5 = { class: "bulk-main" };
const _hoisted_6 = { class: "hero-card" };
const _hoisted_7 = { class: "hero-copy" };
const _hoisted_8 = { class: "hero-actions" };
const _hoisted_9 = { class: "btn file-btn" };
const _hoisted_10 = { class: "hero-side" };
const _hoisted_11 = { class: "stat" };
const _hoisted_12 = { class: "stat" };
const _hoisted_13 = { class: "privacy" };
const _hoisted_14 = { class: "work-card" };
const _hoisted_15 = { class: "work-head" };
const _hoisted_16 = { class: "work-title" };
const _hoisted_17 = { class: "work-actions" };
const _hoisted_18 = ["disabled"];
const _hoisted_19 = { class: "grid-hint" };
const _hoisted_20 = {
  key: 0,
  class: "bad-hint"
};
const _hoisted_21 = {
  key: 1,
  class: "ok-hint"
};
const _hoisted_22 = { class: "grid" };
const _hoisted_23 = { key: 0 };
const _hoisted_24 = { class: "name-line" };
const _hoisted_25 = { class: "rowno" };
const _hoisted_26 = ["onUpdate:modelValue", "placeholder"];
const _hoisted_27 = ["onClick"];
const _hoisted_28 = {
  key: 0,
  class: "row-err"
};
const _hoisted_29 = {
  key: 0,
  class: "img-line"
};
const _hoisted_30 = ["onUpdate:modelValue", "placeholder"];
const _hoisted_31 = {
  key: 0,
  class: "thumb"
};
const _hoisted_32 = ["src"];
const _hoisted_33 = {
  key: 1,
  class: "thumb empty"
};
const _hoisted_34 = ["onUpdate:modelValue", "placeholder", "inputmode"];
const _hoisted_35 = { class: "grid-foot" };
const _hoisted_36 = { class: "tail-card" };
const _hoisted_37 = { class: "tail-ico" };
const _hoisted_38 = { class: "sheet" };
const _hoisted_39 = { class: "sheet-head" };
const _hoisted_40 = { class: "sheet-body" };
const _hoisted_41 = { class: "edit-grid" };
const _hoisted_42 = { key: 0 };
const _hoisted_43 = ["onUpdate:modelValue", "placeholder"];
const _hoisted_44 = ["onUpdate:modelValue", "placeholder", "inputmode"];
const _hoisted_45 = { key: 2 };
const _hoisted_46 = {
  key: 3,
  class: "edit-thumb"
};
const _hoisted_47 = ["src"];
const _hoisted_48 = { class: "sheet" };
const _hoisted_49 = { class: "sheet-head" };
const _hoisted_50 = { class: "sheet-body" };
const _hoisted_51 = { class: "sheet-foot" };
const _hoisted_52 = { class: "modal" };
const _hoisted_53 = { class: "modal-ico" };
const _hoisted_54 = { class: "modal-actions" };
const _hoisted_55 = {
  key: 3,
  class: "toast"
};
const DRAFT_KEY = "bz83_bulk_import_draft_v1";
const HANDOFF_KEY = "bz83_bulk_import_handoff";
const _sfc_main = {
  __name: "ImportToolApp",
  setup(__props) {
    const COLS = [
      { i: 0, k: "name", label: "商品名称", w: 184, ph: "如 街景胶带整卷", req: true, hint: "导入时靠名称认商品，同名会按「更新 / 跳过 / 另建」处理" },
      { i: 1, k: "price", label: "售价", w: 82, ph: "0.00", req: true, type: "number", hint: "必须大于 0" },
      { i: 2, k: "cost", label: "商品成本", w: 88, ph: "0.00", type: "number", hint: "进价，用来算毛利" },
      { i: 3, k: "other", label: "其他成本", w: 88, ph: "0.00", type: "number", hint: "包装、耗材等" },
      { i: 4, k: "stock", label: "库存", w: 76, ph: "0", type: "number", hint: "可填小数，称重商品也用它" },
      { i: 5, k: "cat", label: "分类", w: 152, ph: "胶带 / 分装", hint: "一级 / 二级，用斜杠或竖线分隔" },
      { i: 6, k: "barcode", label: "条形码", w: 130, ph: "扫码或手填", hint: "12 / 13 位都能扫" },
      { i: 7, k: "trace", label: "追溯码", w: 116, ph: "批次 / 来源", hint: "自己记批次用，可空" },
      { i: 8, k: "unit", label: "单位", w: 62, ph: "件" },
      { i: 9, k: "step", label: "步长", w: 62, ph: "1", type: "number", hint: "称重填 0.01" },
      { i: 10, k: "low", label: "低库存阈值", w: 86, ph: "5", type: "number", hint: "0 表示不提醒" },
      { i: 11, k: "desc", label: "商品描述", w: 220, ph: "一句话说明，可空", long: true },
      { i: 12, k: "img", label: "图片链接", w: 208, ph: "https://…", hint: "只收 http(s) 链接，右边可预览" },
      { i: 13, k: "split", label: "分装来源", w: 136, ph: "母商品名", hint: "从整卷拆出来时填" },
      { i: 14, k: "per", label: "每卷可拆", w: 78, ph: "份数", type: "number" }
    ];
    const rows = ref([]);
    const gridEl = ref(null);
    const saveState = ref("本机草稿");
    const toast = ref("");
    let toastTimer = null;
    const editorOpen = ref(false);
    const editIndex = ref(-1);
    const draft = ref(emptyRow());
    const pasteOpen = ref(false);
    const pasteText = ref("");
    const handoffOpen = ref(false);
    const sending = ref(false);
    function emptyRow() {
      return new Array(IMP_COLS.length).fill("");
    }
    function padRow(r) {
      const out = emptyRow();
      for (let i = 0; i < out.length; i++) out[i] = r && r[i] != null ? String(r[i]) : "";
      return out;
    }
    function rowHasContent(r) {
      return (r || []).some((v) => String(v == null ? "" : v).trim() !== "");
    }
    function trimRow(r) {
      return r.map((v) => String(v == null ? "" : v).trim());
    }
    function say(text) {
      toast.value = text;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toast.value = "";
      }, 2600);
    }
    function saveDraft() {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: 1, rows: rows.value, at: Date.now() }));
        saveState.value = "已自动存草稿";
      } catch (e) {
        saveState.value = "草稿存不下，先导出";
      }
    }
    let saveTimer = null;
    watch(rows, () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(saveDraft, 450);
    }, { deep: true });
    function restoreDraft() {
      try {
        const raw = localStorage.getItem(DRAFT_KEY);
        const obj = raw ? JSON.parse(raw) : null;
        if (obj && Array.isArray(obj.rows)) rows.value = obj.rows.map(padRow);
      } catch (e) {
      }
      if (!rows.value.length) addRows(8, false);
      else if (rows.value.length < 4) addRows(4 - rows.value.length, false);
    }
    function addRows(n = 1, scroll = true) {
      for (let i = 0; i < n; i++) rows.value.push(emptyRow());
      if (scroll) {
        nextTick(() => {
          if (gridEl.value) gridEl.value.scrollTop = gridEl.value.scrollHeight;
        });
      }
    }
    function dropEmpty() {
      const kept = rows.value.filter(rowHasContent);
      rows.value = kept.length ? kept : [emptyRow()];
      addRows(Math.max(0, 4 - rows.value.length), false);
      say("空行已收掉，剩 " + dataRows.value.length + " 行");
    }
    function errorsOf(r) {
      const e = [];
      const name = String(r[0] || "").trim();
      const price = String(r[1] || "").trim();
      if (!name) e.push("缺名称");
      if (!price) e.push("缺售价");
      else if (!isFinite(Number(price)) || Number(price) <= 0) e.push("售价要大于 0");
      const stock = String(r[4] || "").trim();
      if (stock && (!isFinite(Number(stock)) || Number(stock) < 0)) e.push("库存要是 0 或正数");
      const step = String(r[9] || "").trim();
      if (step && (!isFinite(Number(step)) || Number(step) <= 0)) e.push("步长要大于 0");
      const low = String(r[10] || "").trim();
      if (low && (!isFinite(Number(low)) || Number(low) < 0)) e.push("阈值要是 0 或正数");
      const split = String(r[13] || "").trim();
      const per = String(r[14] || "").trim();
      if (per && (!split || !isFinite(Number(per)) || Number(per) <= 0)) e.push("填了每卷可拆，就要写分装来源");
      return e;
    }
    const dataRows = computed(() => rows.value.filter(rowHasContent));
    const errorRows = computed(() => dataRows.value.filter((r) => errorsOf(r).length));
    const stats = computed(() => ({
      rows: dataRows.value.length,
      bad: errorRows.value.length,
      img: dataRows.value.filter((r) => /^https?:\/\//i.test(String(r[12] || "").trim())).length,
      split: dataRows.value.filter((r) => String(r[13] || "").trim()).length
    }));
    function rowError(r) {
      return errorsOf(r)[0] || "";
    }
    function imgUrl(v) {
      const s = String(v || "").trim();
      return /^https?:\/\//i.test(s) ? s : "";
    }
    function imgBroken(e) {
      e.target.style.display = "none";
    }
    function editRow(i) {
      editIndex.value = i;
      draft.value = [...rows.value[i]];
      editorOpen.value = true;
    }
    function saveEditor() {
      if (editIndex.value < 0) return;
      rows.value[editIndex.value] = padRow(draft.value);
      editorOpen.value = false;
      editIndex.value = -1;
    }
    function duplicateRow() {
      if (editIndex.value < 0) return;
      const copy = padRow(rows.value[editIndex.value]);
      rows.value.splice(editIndex.value + 1, 0, copy);
      editorOpen.value = false;
      say("已复制一行，接着改");
    }
    function deleteRow() {
      if (editIndex.value < 0) return;
      rows.value.splice(editIndex.value, 1);
      if (!rows.value.length) addRows(4, false);
      editorOpen.value = false;
      editIndex.value = -1;
      say("这一行已删除");
    }
    const draftErrors = computed(() => errorsOf(draft.value));
    function pasteFromClipboard() {
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        say("浏览器不让读剪贴板，点输入框长按粘贴也一样");
        return;
      }
      navigator.clipboard.readText().then((t) => {
        pasteText.value = t;
      }).catch(() => {
        say("没读到剪贴板，点输入框长按粘贴也一样");
      });
    }
    function appendTable(table, fromFile) {
      const data = table.filter((r) => r && r.some((c) => String(c == null ? "" : c).trim() !== ""));
      if (!data.length) {
        say("没读到内容");
        return 0;
      }
      let out = [];
      const headMap = detectMap(data[0] || []);
      if (headMap.name != null && headMap.price != null) {
        out = buildRows(data, 0, headMap).map(productToRow);
      } else {
        out = data.map((r) => padRow(r.slice(0, IMP_COLS.length)));
      }
      out = out.filter(rowHasContent);
      if (!out.length) {
        say("这些行里没有可用的商品");
        return 0;
      }
      rows.value = rows.value.filter(rowHasContent).concat(out);
      addRows(Math.max(0, 5 - rows.value.length), false);
      say((fromFile ? "读入 " : "粘贴了 ") + out.length + " 行，检查一下再导入");
      return out.length;
    }
    function doPaste() {
      const text = String(pasteText.value || "").replace(/^\uFEFF/, "").trim();
      if (!text) {
        say("先粘贴点内容");
        return;
      }
      let table = [];
      if (text.indexOf("	") >= 0) {
        table = text.split(/\r?\n/).filter((l) => l.trim() !== "").map((l) => l.split("	"));
      } else {
        table = parseCSV(text);
      }
      if (appendTable(table, false)) {
        pasteOpen.value = false;
        pasteText.value = "";
      }
    }
    async function onFile(e) {
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!f) return;
      try {
        const { raw } = await readTableFile(f);
        let head = null;
        for (let i = 0; i < Math.min(6, raw.length); i++) {
          const map = detectMap(raw[i] || []);
          if (map.name != null && map.price != null) {
            head = { idx: i, map };
            break;
          }
        }
        if (!head) {
          say("没认出表头：前 6 行要同时有「商品名称」和「售价」");
          return;
        }
        appendTable(raw.slice(head.idx), true);
      } catch (err) {
        say(err && err.message ? err.message : "这个文件读不出来，另存为 xlsx / csv 再试");
      }
    }
    function downloadBlob(name, data, mime) {
      const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4e3);
    }
    function downloadTemplate() {
      downloadBlob("83摊盈助手-商品导入模板-含示例.csv", new Blob([templateCSV()], { type: "text/csv;charset=utf-8" }));
      say("模板已下载：15 列 + 4 条示例");
    }
    function productToRow(p) {
      const n = (v) => v == null || v === "" || !isFinite(Number(v)) ? "" : String(v);
      const cat = p.catPath || (p.catParent && p.cat ? p.catParent + " / " + p.cat : p.cat || "");
      return padRow([
        p.name || "",
        n(p.price),
        n(p.cost),
        n(p.other),
        n(p.stock),
        cat,
        p.barcode || "",
        p.traceCode || "",
        p.unit || "",
        n(p.step),
        p.lowStock == null ? "" : String(p.lowStock),
        p.desc || "",
        p.img || "",
        p.splitFrom || "",
        p.splitPer ? String(p.splitPer) : ""
      ]);
    }
    function exportXlsx(silent) {
      const data = dataRows.value.map(trimRow);
      if (!data.length) {
        say("先填至少一款商品");
        return false;
      }
      if (errorRows.value.length) {
        const first = rows.value.findIndex((r) => rowHasContent(r) && errorsOf(r).length);
        if (first >= 0) editRow(first);
        say("还有 " + errorRows.value.length + " 行没填对，先补名称和售价");
        return false;
      }
      const out = [IMP_COLS.map((v) => ({ v, s: STYLE.head }))];
      data.forEach((r) => {
        out.push(r.map((v, i) => {
          if (i === 11 || i === 12) return { v, s: STYLE.wrapBorder };
          if (i === 1 || i === 2 || i === 3) return { v: Number(v) || 0, s: STYLE.moneyTop };
          if ((i === 4 || i === 9 || i === 10 || i === 14) && v !== "" && isFinite(Number(v))) {
            return { v: Number(v), s: STYLE.top };
          }
          return { v, s: STYLE.top };
        }));
      });
      const visualWidth = (v) => Array.from(String(v || "")).reduce((n, ch) => n + (/[^\x00-\xff]/.test(ch) ? 2 : 1), 0);
      const lineCount = (v, width) => String(v || "").split("\n").reduce((n, part) => n + Math.max(1, Math.ceil(visualWidth(part) / width)), 0);
      const heights = {};
      out.slice(1).forEach((r, i) => {
        const lines = Math.max(lineCount(r[11].v, 36), lineCount(r[12].v, 36), 1);
        heights[i + 2] = Math.min(180, Math.max(22, lines * 16 + 8));
      });
      const bytes = buildXlsx([{
        name: "商品导入",
        cols: [20, 9, 9, 9, 9, 18, 17, 17, 7, 7, 9, 38, 38, 18, 9],
        rows: out,
        heights,
        freeze: 1,
        filter: true
      }]);
      const name = "83摊盈助手-商品导入-批量录入-" + (/* @__PURE__ */ new Date()).toISOString().slice(0, 10) + ".xlsx";
      downloadBlob(name, bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      if (!silent) say("已导出 " + data.length + " 行 Excel，回账本「导入商品」选它");
      return true;
    }
    function sendToLedger() {
      if (sending.value) return;
      const data = dataRows.value.map(trimRow);
      if (!data.length) {
        say("先填至少一款商品");
        return;
      }
      if (errorRows.value.length) {
        const first = rows.value.findIndex((r) => rowHasContent(r) && errorsOf(r).length);
        if (first >= 0) editRow(first);
        say("还有 " + errorRows.value.length + " 行没填对，先补名称和售价");
        return;
      }
      const payload = { v: 1, type: "83-bulk-import", at: Date.now(), rows: data };
      try {
        localStorage.setItem(HANDOFF_KEY, JSON.stringify(payload));
      } catch (e) {
        say("行数太多，浏览器存不下，先导出 Excel 再手动选文件");
        exportXlsx(true);
        return;
      }
      sending.value = true;
      if (window.opener && !window.opener.closed) {
        try {
          window.opener.postMessage({ type: "83-bulk-import" }, location.origin);
        } catch (e) {
        }
        try {
          window.opener.focus();
        } catch (e) {
        }
        handoffOpen.value = true;
        setTimeout(() => {
          try {
            window.close();
          } catch (e) {
          }
        }, 900);
        setTimeout(() => {
          sending.value = false;
        }, 1200);
      } else {
        location.href = "./?open=import";
      }
    }
    onMounted(() => {
      restoreDraft();
      document.addEventListener("keydown", onKey);
    });
    onBeforeUnmount(() => {
      document.removeEventListener("keydown", onKey);
      clearTimeout(saveTimer);
      clearTimeout(toastTimer);
    });
    function onKey(e) {
      if (e.key === "Escape") {
        if (editorOpen.value) saveEditor();
        else if (pasteOpen.value) pasteOpen.value = false;
        else if (handoffOpen.value) handoffOpen.value = false;
      }
    }
    return (_ctx, _cache) => {
      return openBlock(), createElementBlock("div", _hoisted_1, [
        createBaseVNode("header", _hoisted_2, [
          createBaseVNode("a", _hoisted_3, [
            createVNode(_sfc_main$1, {
              name: "back",
              size: 15
            }),
            _cache[11] || (_cache[11] = createBaseVNode("span", null, "返回账本", -1))
          ]),
          createBaseVNode("div", _hoisted_4, [
            createVNode(BrandMark, { size: 30 }),
            _cache[12] || (_cache[12] = createBaseVNode("span", null, [
              createBaseVNode("b", null, "批量录入商品"),
              createBaseVNode("small", null, "83摊盈助手 · 商品导入前置页")
            ], -1))
          ]),
          _cache[13] || (_cache[13] = createBaseVNode("span", { class: "col-badge" }, "15 列对齐", -1))
        ]),
        createBaseVNode("main", _hoisted_5, [
          createBaseVNode("section", _hoisted_6, [
            createBaseVNode("div", _hoisted_7, [
              _cache[17] || (_cache[17] = createBaseVNode("span", { class: "eyebrow" }, [
                createBaseVNode("i"),
                createTextVNode("商品多的时候，别再一款一款点新增")
              ], -1)),
              _cache[18] || (_cache[18] = createBaseVNode("h1", null, [
                createTextVNode("在表里一次填几十款，"),
                createBaseVNode("br", { class: "br-pc" }),
                createTextVNode("填完直接送回账本。")
              ], -1)),
              _cache[19] || (_cache[19] = createBaseVNode("p", null, "列名、顺序和「商品导入」一模一样，不用记字段。能从 Excel 粘贴，也能导入现成表格；图片链接填上就能预览。", -1)),
              createBaseVNode("div", _hoisted_8, [
                createBaseVNode("button", {
                  class: "btn primary",
                  type: "button",
                  onClick: _cache[0] || (_cache[0] = ($event) => addRows(10))
                }, [
                  createVNode(_sfc_main$1, {
                    name: "plus",
                    size: 15
                  }),
                  _cache[14] || (_cache[14] = createTextVNode("一次加 10 行 ", -1))
                ]),
                createBaseVNode("button", {
                  class: "btn",
                  type: "button",
                  onClick: _cache[1] || (_cache[1] = ($event) => pasteOpen.value = true)
                }, [
                  createVNode(_sfc_main$1, {
                    name: "list",
                    size: 15
                  }),
                  _cache[15] || (_cache[15] = createTextVNode("从 Excel 粘贴 ", -1))
                ]),
                createBaseVNode("label", _hoisted_9, [
                  createVNode(_sfc_main$1, {
                    name: "upload",
                    size: 15
                  }),
                  _cache[16] || (_cache[16] = createTextVNode("导入表格 ", -1)),
                  createBaseVNode("input", {
                    type: "file",
                    accept: ".xlsx,.xls,.csv,text/csv",
                    onChange: onFile
                  }, null, 32)
                ])
              ])
            ]),
            createBaseVNode("div", _hoisted_10, [
              createBaseVNode("div", _hoisted_11, [
                createBaseVNode("b", null, toDisplayString(stats.value.rows), 1),
                _cache[20] || (_cache[20] = createBaseVNode("span", null, "行有内容", -1))
              ]),
              createBaseVNode("div", {
                class: normalizeClass(["stat", { warn: stats.value.bad }])
              }, [
                createBaseVNode("b", null, toDisplayString(stats.value.bad), 1),
                _cache[21] || (_cache[21] = createBaseVNode("span", null, "行待补", -1))
              ], 2),
              createBaseVNode("div", _hoisted_12, [
                createBaseVNode("b", null, toDisplayString(stats.value.img), 1),
                _cache[22] || (_cache[22] = createBaseVNode("span", null, "张图有链接", -1))
              ]),
              createBaseVNode("div", _hoisted_13, [
                createVNode(_sfc_main$1, {
                  name: "box",
                  size: 13
                }),
                _cache[23] || (_cache[23] = createTextVNode("数据只在这台设备的浏览器里，不上传", -1))
              ])
            ])
          ]),
          _cache[29] || (_cache[29] = createStaticVNode('<section class="steps" aria-label="使用步骤" data-v-7cdbd8b4><div class="step" data-v-7cdbd8b4><em data-v-7cdbd8b4>1</em><span data-v-7cdbd8b4><b data-v-7cdbd8b4>粘贴或导入</b><small data-v-7cdbd8b4>从 Excel 选一整块复制，粘进来自动分列</small></span></div><div class="step" data-v-7cdbd8b4><em data-v-7cdbd8b4>2</em><span data-v-7cdbd8b4><b data-v-7cdbd8b4>补名称和售价</b><small data-v-7cdbd8b4>红框行点「⋯」单独改，图片链接可预览</small></span></div><div class="step" data-v-7cdbd8b4><em data-v-7cdbd8b4>3</em><span data-v-7cdbd8b4><b data-v-7cdbd8b4>送回账本导入</b><small data-v-7cdbd8b4>自动打开「导入商品」，预览后确认</small></span></div></section>', 1)),
          createBaseVNode("section", _hoisted_14, [
            createBaseVNode("div", _hoisted_15, [
              createBaseVNode("div", _hoisted_16, [
                _cache[24] || (_cache[24] = createBaseVNode("b", null, "商品清单", -1)),
                createBaseVNode("span", null, toDisplayString(saveState.value) + " · 空行不会导出", 1)
              ]),
              createBaseVNode("div", _hoisted_17, [
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: downloadTemplate
                }, "下载模板"),
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: _cache[2] || (_cache[2] = ($event) => exportXlsx(false))
                }, "导出 Excel"),
                createBaseVNode("button", {
                  class: "btn sm primary",
                  type: "button",
                  disabled: sending.value,
                  onClick: sendToLedger
                }, toDisplayString(sending.value ? "正在送回…" : "送去账本导入"), 9, _hoisted_18)
              ])
            ]),
            createBaseVNode("div", _hoisted_19, [
              _cache[27] || (_cache[27] = createBaseVNode("span", null, [
                createBaseVNode("i", { class: "dot jade" }),
                createTextVNode("横向滑动看后面几列；名称列固定在左边")
              ], -1)),
              stats.value.bad ? (openBlock(), createElementBlock("span", _hoisted_20, [
                _cache[25] || (_cache[25] = createBaseVNode("i", { class: "dot clay" }, null, -1)),
                createTextVNode(toDisplayString(stats.value.bad) + " 行待补，点行首「⋯」改", 1)
              ])) : (openBlock(), createElementBlock("span", _hoisted_21, [..._cache[26] || (_cache[26] = [
                createBaseVNode("i", { class: "dot jade" }, null, -1),
                createTextVNode("当前行都填对了", -1)
              ])]))
            ]),
            createBaseVNode("div", {
              ref_key: "gridEl",
              ref: gridEl,
              class: "grid-wrap"
            }, [
              createBaseVNode("table", _hoisted_22, [
                createBaseVNode("colgroup", null, [
                  (openBlock(), createElementBlock(Fragment, null, renderList(COLS, (c) => {
                    return createBaseVNode("col", {
                      key: c.k,
                      style: normalizeStyle({ width: c.w + "px" })
                    }, null, 4);
                  }), 64))
                ]),
                createBaseVNode("thead", null, [
                  createBaseVNode("tr", null, [
                    (openBlock(), createElementBlock(Fragment, null, renderList(COLS, (c, ci) => {
                      return createBaseVNode("th", {
                        key: c.k,
                        class: normalizeClass({ "name-th": ci === 0 }),
                        style: normalizeStyle({ left: ci === 0 ? "0px" : "" })
                      }, [
                        createBaseVNode("span", null, [
                          createTextVNode(toDisplayString(c.label), 1),
                          c.req ? (openBlock(), createElementBlock("em", _hoisted_23, "*")) : createCommentVNode("", true)
                        ])
                      ], 6);
                    }), 64))
                  ])
                ]),
                createBaseVNode("tbody", null, [
                  (openBlock(true), createElementBlock(Fragment, null, renderList(rows.value, (r, ri) => {
                    return openBlock(), createElementBlock("tr", {
                      key: ri,
                      class: normalizeClass({ bad: rowHasContent(r) && errorsOf(r).length })
                    }, [
                      createBaseVNode("td", {
                        class: normalizeClass(["name-cell", { "name-th": true }])
                      }, [
                        createBaseVNode("div", _hoisted_24, [
                          createBaseVNode("span", _hoisted_25, toDisplayString(ri + 1), 1),
                          withDirectives(createBaseVNode("input", {
                            "onUpdate:modelValue": ($event) => r[0] = $event,
                            placeholder: COLS[0].ph,
                            autocomplete: "off"
                          }, null, 8, _hoisted_26), [
                            [vModelText, r[0]]
                          ]),
                          createBaseVNode("button", {
                            class: "row-more",
                            type: "button",
                            "aria-label": "编辑这一行",
                            onClick: ($event) => editRow(ri)
                          }, [
                            createVNode(_sfc_main$1, {
                              name: "dots",
                              size: 15
                            })
                          ], 8, _hoisted_27)
                        ]),
                        rowHasContent(r) && rowError(r) ? (openBlock(), createElementBlock("span", _hoisted_28, toDisplayString(rowError(r)), 1)) : createCommentVNode("", true)
                      ]),
                      (openBlock(true), createElementBlock(Fragment, null, renderList(COLS.slice(1), (c) => {
                        return openBlock(), createElementBlock("td", {
                          key: c.k,
                          class: normalizeClass({ "img-td": c.k === "img" })
                        }, [
                          c.k === "img" ? (openBlock(), createElementBlock("div", _hoisted_29, [
                            withDirectives(createBaseVNode("input", {
                              "onUpdate:modelValue": ($event) => r[c.i] = $event,
                              placeholder: c.ph,
                              autocomplete: "off"
                            }, null, 8, _hoisted_30), [
                              [vModelText, r[c.i]]
                            ]),
                            imgUrl(r[c.i]) ? (openBlock(), createElementBlock("span", _hoisted_31, [
                              createBaseVNode("img", {
                                src: imgUrl(r[c.i]),
                                alt: "",
                                loading: "lazy",
                                onError: imgBroken
                              }, null, 40, _hoisted_32)
                            ])) : (openBlock(), createElementBlock("span", _hoisted_33, [
                              createVNode(_sfc_main$1, {
                                name: "link",
                                size: 13
                              })
                            ]))
                          ])) : withDirectives((openBlock(), createElementBlock("input", {
                            key: 1,
                            "onUpdate:modelValue": ($event) => r[c.i] = $event,
                            placeholder: c.ph,
                            inputmode: c.type === "number" ? "decimal" : "text",
                            autocomplete: "off"
                          }, null, 8, _hoisted_34)), [
                            [vModelText, r[c.i]]
                          ])
                        ], 2);
                      }), 128))
                    ], 2);
                  }), 128))
                ])
              ])
            ], 512),
            createBaseVNode("div", _hoisted_35, [
              createBaseVNode("div", null, [
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: _cache[3] || (_cache[3] = ($event) => addRows(1))
                }, "+ 加一行"),
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: _cache[4] || (_cache[4] = ($event) => addRows(10))
                }, "+ 加 10 行"),
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: dropEmpty
                }, "收掉空行")
              ]),
              createBaseVNode("span", null, toDisplayString(stats.value.rows) + " 行 · " + toDisplayString(stats.value.split) + " 个分装 · 导出为 15 列 xlsx", 1)
            ])
          ]),
          createBaseVNode("section", _hoisted_36, [
            createBaseVNode("div", _hoisted_37, [
              createVNode(_sfc_main$1, {
                name: "box",
                size: 18
              })
            ]),
            _cache[28] || (_cache[28] = createBaseVNode("div", null, [
              createBaseVNode("b", null, "填完为什么还要回账本点一次「导入」？"),
              createBaseVNode("p", null, "这里只负责填表，不直接改商品库。送回账本后，导入页会先给你看预览：多少行会新增、多少行同名、会不会新建分类，确认后才落库，填错了还能退。")
            ], -1))
          ])
        ]),
        editorOpen.value ? (openBlock(), createElementBlock("div", {
          key: 0,
          class: "mask",
          onClick: withModifiers(saveEditor, ["self"])
        }, [
          createBaseVNode("div", _hoisted_38, [
            createBaseVNode("header", _hoisted_39, [
              createBaseVNode("div", null, [
                createBaseVNode("b", null, "第 " + toDisplayString(editIndex.value + 1) + " 行 · 商品详情", 1),
                createBaseVNode("span", null, toDisplayString(draftErrors.value.length ? draftErrors.value.join(" / ") : "这一行已经填对了"), 1)
              ]),
              createBaseVNode("button", {
                class: "icon-btn",
                type: "button",
                "aria-label": "关闭",
                onClick: saveEditor
              }, [
                createVNode(_sfc_main$1, {
                  name: "close",
                  size: 18
                })
              ])
            ]),
            createBaseVNode("div", _hoisted_40, [
              createBaseVNode("div", _hoisted_41, [
                (openBlock(), createElementBlock(Fragment, null, renderList(COLS, (c) => {
                  return createBaseVNode("div", {
                    key: c.k,
                    class: normalizeClass(["edit-field", { wide: c.k === "name" || c.k === "desc" || c.k === "img" }])
                  }, [
                    createBaseVNode("label", null, [
                      createTextVNode(toDisplayString(c.label), 1),
                      c.req ? (openBlock(), createElementBlock("em", _hoisted_42, "*")) : createCommentVNode("", true)
                    ]),
                    c.k === "desc" ? withDirectives((openBlock(), createElementBlock("textarea", {
                      key: 0,
                      "onUpdate:modelValue": ($event) => draft.value[c.i] = $event,
                      rows: "3",
                      placeholder: c.ph
                    }, null, 8, _hoisted_43)), [
                      [vModelText, draft.value[c.i]]
                    ]) : withDirectives((openBlock(), createElementBlock("input", {
                      key: 1,
                      "onUpdate:modelValue": ($event) => draft.value[c.i] = $event,
                      placeholder: c.ph,
                      inputmode: c.type === "number" ? "decimal" : "text",
                      autocomplete: "off"
                    }, null, 8, _hoisted_44)), [
                      [vModelText, draft.value[c.i]]
                    ]),
                    c.hint ? (openBlock(), createElementBlock("small", _hoisted_45, toDisplayString(c.hint), 1)) : createCommentVNode("", true),
                    c.k === "img" && imgUrl(draft.value[c.i]) ? (openBlock(), createElementBlock("span", _hoisted_46, [
                      createBaseVNode("img", {
                        src: imgUrl(draft.value[c.i]),
                        alt: "图片预览",
                        loading: "lazy"
                      }, null, 8, _hoisted_47)
                    ])) : createCommentVNode("", true)
                  ], 2);
                }), 64))
              ])
            ]),
            createBaseVNode("footer", { class: "sheet-foot" }, [
              createBaseVNode("button", {
                class: "btn danger-ghost",
                type: "button",
                onClick: deleteRow
              }, "删除此行"),
              createBaseVNode("button", {
                class: "btn",
                type: "button",
                onClick: duplicateRow
              }, "复制一行"),
              createBaseVNode("button", {
                class: "btn primary",
                type: "button",
                onClick: saveEditor
              }, "完成")
            ])
          ])
        ])) : createCommentVNode("", true),
        pasteOpen.value ? (openBlock(), createElementBlock("div", {
          key: 1,
          class: "mask",
          onClick: _cache[8] || (_cache[8] = withModifiers(($event) => pasteOpen.value = false, ["self"]))
        }, [
          createBaseVNode("div", _hoisted_48, [
            createBaseVNode("header", _hoisted_49, [
              _cache[30] || (_cache[30] = createBaseVNode("div", null, [
                createBaseVNode("b", null, "从 Excel 粘贴"),
                createBaseVNode("span", null, "整块选中复制，直接粘；第一行有表头也能认")
              ], -1)),
              createBaseVNode("button", {
                class: "icon-btn",
                type: "button",
                "aria-label": "关闭",
                onClick: _cache[5] || (_cache[5] = ($event) => pasteOpen.value = false)
              }, [
                createVNode(_sfc_main$1, {
                  name: "close",
                  size: 18
                })
              ])
            ]),
            createBaseVNode("div", _hoisted_50, [
              withDirectives(createBaseVNode("textarea", {
                "onUpdate:modelValue": _cache[6] || (_cache[6] = ($event) => pasteText.value = $event),
                class: "paste-box",
                rows: "9",
                placeholder: "商品名称	售价	商品成本	其他成本	库存	分类	条形码…\n街景胶带整卷	16.80	8.00	0.40	3	胶带	690000000001…"
              }, null, 512), [
                [vModelText, pasteText.value]
              ]),
              createBaseVNode("div", { class: "paste-tip" }, [
                _cache[31] || (_cache[31] = createBaseVNode("span", null, "没有表头时，按 15 列顺序读；只有名称和售价两列也能先粘进来。", -1)),
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: pasteFromClipboard
                }, "读剪贴板")
              ])
            ]),
            createBaseVNode("footer", _hoisted_51, [
              createBaseVNode("button", {
                class: "btn",
                type: "button",
                onClick: _cache[7] || (_cache[7] = ($event) => pasteOpen.value = false)
              }, "算了"),
              createBaseVNode("button", {
                class: "btn primary",
                type: "button",
                onClick: doPaste
              }, "粘进来")
            ])
          ])
        ])) : createCommentVNode("", true),
        handoffOpen.value ? (openBlock(), createElementBlock("div", {
          key: 2,
          class: "mask",
          onClick: _cache[10] || (_cache[10] = withModifiers(($event) => handoffOpen.value = false, ["self"]))
        }, [
          createBaseVNode("div", _hoisted_52, [
            createBaseVNode("div", _hoisted_53, [
              createVNode(_sfc_main$1, {
                name: "check",
                size: 26
              })
            ]),
            _cache[33] || (_cache[33] = createBaseVNode("b", null, "已送回账本", -1)),
            createBaseVNode("p", null, toDisplayString(stats.value.rows) + " 行商品已经交给「导入商品」，账本那边会自动打开预览。", 1),
            _cache[34] || (_cache[34] = createBaseVNode("div", { class: "modal-steps" }, [
              createBaseVNode("span", null, [
                createBaseVNode("em", null, "1"),
                createTextVNode("看预览：新增 / 同名 / 新分类")
              ]),
              createBaseVNode("span", null, [
                createBaseVNode("em", null, "2"),
                createTextVNode("勾选允许覆盖的字段")
              ]),
              createBaseVNode("span", null, [
                createBaseVNode("em", null, "3"),
                createTextVNode("点「确认导入」才落库")
              ])
            ], -1)),
            createBaseVNode("div", _hoisted_54, [
              _cache[32] || (_cache[32] = createBaseVNode("a", {
                class: "btn primary",
                href: "./?open=import"
              }, "没跳过去？点这里", -1)),
              createBaseVNode("button", {
                class: "btn",
                type: "button",
                onClick: _cache[9] || (_cache[9] = ($event) => handoffOpen.value = false)
              }, "留在这页")
            ])
          ])
        ])) : createCommentVNode("", true),
        toast.value ? (openBlock(), createElementBlock("div", _hoisted_55, toDisplayString(toast.value), 1)) : createCommentVNode("", true)
      ]);
    };
  }
};
const ImportToolApp = /* @__PURE__ */ _export_sfc(_sfc_main, [["__scopeId", "data-v-7cdbd8b4"]]);
createApp(ImportToolApp).mount("#bulk");
