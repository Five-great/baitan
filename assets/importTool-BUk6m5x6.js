import "./modulepreload-polyfill-DaKOjhqt.js";
import { r as ref, w as watch, o as onMounted, p as onBeforeUnmount, b as openBlock, c as createElementBlock, d as createBaseVNode, q as createVNode, f as createTextVNode, t as toDisplayString, h as normalizeClass, s as withDirectives, v as vShow, i as createCommentVNode, j as createStaticVNode, F as Fragment, e as renderList, n as normalizeStyle, g as withModifiers, x as vModelText, y as createBlock, z as vModelSelect, A as vModelCheckbox, B as vModelDynamic, C as nextTick, l as computed, m as createApp } from "./runtime-dom.esm-bundler-nCZpA0I4.js";
import { _ as _export_sfc, I as IMP_COLS, a as _sfc_main$1, B as BrandMark, b as ImageCropSheet, r as readTableFile, d as detectMap, c as buildImportTemplateXlsx, e as IMPORT_TEMPLATE_XLSX_NAME, t as templateCSV, i as isBulkImageRef, S as STYLE, f as buildXlsx, g as clearBulkImages, h as getBulkImage, j as deleteBulkImages, p as parseCSV, u as uploadToImgHost, k as putBulkImage, l as buildRows, m as cleanupBulkImages, n as BULK_IMAGE_TTL_MS, s as stdin_default } from "./bulkImages-6g6DcmAQ.js";
import { U as UNITS } from "./schema-bTvutXbW.js";
const _hoisted_1 = { class: "bulk-page" };
const _hoisted_2 = { class: "bulk-top" };
const _hoisted_3 = { class: "top-title" };
const _hoisted_4 = { class: "bulk-main" };
const _hoisted_5 = { class: "hero-card" };
const _hoisted_6 = { class: "hero-copy" };
const _hoisted_7 = { class: "hero-head" };
const _hoisted_8 = ["aria-expanded"];
const _hoisted_9 = { class: "hero-actions" };
const _hoisted_10 = { class: "btn file-btn" };
const _hoisted_11 = { class: "hero-side" };
const _hoisted_12 = { class: "stat" };
const _hoisted_13 = { class: "stat" };
const _hoisted_14 = { class: "privacy" };
const _hoisted_15 = {
  key: 0,
  class: "newbie-tip"
};
const _hoisted_16 = ["disabled"];
const _hoisted_17 = {
  class: "tut",
  "aria-label": "图文教程"
};
const _hoisted_18 = { class: "tut-note" };
const _hoisted_19 = { class: "work-card" };
const _hoisted_20 = { class: "work-head" };
const _hoisted_21 = { class: "work-title" };
const _hoisted_22 = { class: "work-actions" };
const _hoisted_23 = ["disabled"];
const _hoisted_24 = ["disabled"];
const _hoisted_25 = { class: "grid-hint" };
const _hoisted_26 = {
  key: 0,
  class: "bad-hint"
};
const _hoisted_27 = {
  key: 1,
  class: "ok-hint"
};
const _hoisted_28 = {
  key: 0,
  class: "sel-bar"
};
const _hoisted_29 = { id: "bulk-unit-options" };
const _hoisted_30 = ["value"];
const _hoisted_31 = { id: "bulk-cat-options" };
const _hoisted_32 = ["value"];
const _hoisted_33 = ["checked", "indeterminate"];
const _hoisted_34 = { key: 0 };
const _hoisted_35 = ["title", "onPointerdown", "onDblclick"];
const _hoisted_36 = ["onFocusin", "onClick"];
const _hoisted_37 = { class: "name-line" };
const _hoisted_38 = ["checked", "onChange"];
const _hoisted_39 = { class: "rowno" };
const _hoisted_40 = ["onUpdate:modelValue", "placeholder"];
const _hoisted_41 = ["onClick"];
const _hoisted_42 = {
  key: 0,
  class: "row-err"
};
const _hoisted_43 = {
  key: 0,
  class: "img-line"
};
const _hoisted_44 = ["value", "placeholder", "onInput"];
const _hoisted_45 = ["title", "onClick"];
const _hoisted_46 = ["src"];
const _hoisted_47 = {
  key: 1,
  class: "cat-line"
};
const _hoisted_48 = ["onUpdate:modelValue", "placeholder"];
const _hoisted_49 = ["onClick"];
const _hoisted_50 = {
  key: 2,
  class: "cat-line"
};
const _hoisted_51 = ["onUpdate:modelValue", "placeholder"];
const _hoisted_52 = ["onClick"];
const _hoisted_53 = ["onUpdate:modelValue", "title"];
const _hoisted_54 = ["value"];
const _hoisted_55 = ["onUpdate:modelValue", "placeholder", "inputmode"];
const _hoisted_56 = { class: "grid-foot" };
const _hoisted_57 = { class: "tail-card" };
const _hoisted_58 = { class: "tail-ico" };
const _hoisted_59 = { class: "sheet" };
const _hoisted_60 = { class: "sheet-head" };
const _hoisted_61 = { class: "sheet-body" };
const _hoisted_62 = { class: "edit-grid" };
const _hoisted_63 = { key: 0 };
const _hoisted_64 = {
  key: 0,
  class: "img-edit-block"
};
const _hoisted_65 = { class: "img-tools" };
const _hoisted_66 = {
  key: 0,
  class: "img-choice"
};
const _hoisted_67 = ["src"];
const _hoisted_68 = {
  key: 1,
  class: "img-choice-item current"
};
const _hoisted_69 = ["src"];
const _hoisted_70 = { key: 1 };
const _hoisted_71 = { key: 2 };
const _hoisted_72 = {
  key: 0,
  class: "cat-edit-line"
};
const _hoisted_73 = ["onUpdate:modelValue", "placeholder"];
const _hoisted_74 = {
  key: 1,
  class: "cat-edit-line"
};
const _hoisted_75 = ["onUpdate:modelValue", "placeholder"];
const _hoisted_76 = ["onUpdate:modelValue"];
const _hoisted_77 = ["value"];
const _hoisted_78 = ["onUpdate:modelValue", "placeholder"];
const _hoisted_79 = ["onUpdate:modelValue", "placeholder", "inputmode"];
const _hoisted_80 = { key: 5 };
const _hoisted_81 = { class: "sheet batch-sheet" };
const _hoisted_82 = { class: "sheet-head" };
const _hoisted_83 = { class: "sheet-body" };
const _hoisted_84 = { class: "batch-grid" };
const _hoisted_85 = { class: "batch-check" };
const _hoisted_86 = ["onUpdate:modelValue"];
const _hoisted_87 = { class: "batch-name" };
const _hoisted_88 = ["onUpdate:modelValue", "type", "inputmode", "list", "disabled", "placeholder"];
const _hoisted_89 = ["onUpdate:modelValue", "disabled"];
const _hoisted_90 = ["value"];
const _hoisted_91 = { class: "sheet-foot" };
const _hoisted_92 = { class: "modal batch-choice" };
const _hoisted_93 = { class: "modal-ico" };
const _hoisted_94 = { class: "modal-actions batch-choice-actions" };
const _hoisted_95 = { class: "sheet cat-sheet" };
const _hoisted_96 = { class: "sheet-head" };
const _hoisted_97 = { class: "sheet-body" };
const _hoisted_98 = {
  key: 0,
  class: "cat-options"
};
const _hoisted_99 = ["onClick"];
const _hoisted_100 = {
  key: 1,
  class: "cat-empty"
};
const _hoisted_101 = { class: "sheet-foot" };
const _hoisted_102 = { class: "sheet cat-sheet" };
const _hoisted_103 = { class: "sheet-head" };
const _hoisted_104 = { class: "sheet-body" };
const _hoisted_105 = {
  key: 0,
  class: "cat-options"
};
const _hoisted_106 = ["onClick"];
const _hoisted_107 = {
  key: 1,
  class: "cat-empty"
};
const _hoisted_108 = { class: "sheet-foot" };
const _hoisted_109 = { class: "sheet" };
const _hoisted_110 = { class: "sheet-head" };
const _hoisted_111 = { class: "sheet-body" };
const _hoisted_112 = { class: "sheet-foot" };
const _hoisted_113 = { class: "modal" };
const _hoisted_114 = { class: "modal-ico" };
const _hoisted_115 = { class: "modal-actions" };
const _hoisted_116 = {
  key: 7,
  class: "toast"
};
const DRAFT_KEY = "bz83_bulk_import_draft_v1";
const HANDOFF_KEY = "bz83_bulk_import_handoff";
const IMG_ASPECT = 4 / 3;
const COL_WIDTH_KEY = "bz83_bulk_import_col_widths_v1";
const CAT_KEY = "bz83_bulk_import_cats_v1";
const PROD_KEY = "bz83_bulk_import_products_v1";
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const _sfc_main = {
  __name: "ImportToolApp",
  setup(__props) {
    const HOST_ENABLED = new URLSearchParams(location.search).get("host") === "1";
    const COLS = [
      { i: 0, k: "name", label: "商品名称", w: 140, ph: "如 街景胶带整卷", req: true, hint: "导入时靠名称认商品，同名会按「更新 / 跳过 / 另建」处理" },
      { i: 1, k: "price", label: "售价", w: 82, ph: "0.00", req: true, type: "number", hint: "必须大于 0" },
      { i: 2, k: "cost", label: "商品成本", w: 88, ph: "0.00", type: "number", hint: "进价，用来算毛利" },
      { i: 3, k: "other", label: "其他成本", w: 88, ph: "0.00", type: "number", hint: "包装、耗材等" },
      { i: 4, k: "stock", label: "库存", w: 76, ph: "0", type: "number", hint: "可填小数，称重商品也用它" },
      { i: 5, k: "cat", label: "分类", w: 152, ph: "胶带 / 分装", hint: "一级 / 二级，用斜杠或竖线分隔" },
      { i: 6, k: "barcode", label: "条形码", w: 130, ph: "扫码或手填", hint: "12 / 13 位都能扫" },
      { i: 7, k: "trace", label: "追溯码", w: 116, ph: "批次 / 来源", hint: "自己记批次用，可空" },
      { i: 8, k: "unit", label: "单位", w: 86, ph: "件" },
      { i: 9, k: "step", label: "步长", w: 62, ph: "1", type: "number", hint: "称重填 0.01" },
      { i: 10, k: "low", label: "低库存阈值", w: 86, ph: "5", type: "number", hint: "0 表示不提醒" },
      { i: 11, k: "desc", label: "商品描述", w: 220, ph: "一句话说明，可空", long: true },
      { i: 12, k: "img", label: "图片链接 / 主图", w: 208, ph: "https://… 或点右侧上传", hint: "对应商品主图；可贴链接，也可上传" },
      { i: 13, k: "split", label: "分装来源", w: 136, ph: "母商品名", hint: "从整卷拆出来时填" },
      { i: 14, k: "per", label: "每卷可拆", w: 78, ph: "份数", type: "number" }
    ];
    const rows = ref([]);
    const gridEl = ref(null);
    const selected = ref(/* @__PURE__ */ new Set());
    const activeRow = ref(-1);
    const batchOpen = ref(false);
    const BATCH_FIELDS = [
      { k: "price", i: 1, label: "售价", type: "number" },
      { k: "cost", i: 2, label: "商品成本", type: "number" },
      { k: "other", i: 3, label: "其他成本", type: "number" },
      { k: "stock", i: 4, label: "库存", type: "number" },
      { k: "cat", i: 5, label: "分类", type: "text", list: "bulk-cat-options" },
      { k: "barcode", i: 6, label: "条形码", type: "text" },
      { k: "trace", i: 7, label: "追溯码", type: "text" },
      { k: "unit", i: 8, label: "单位", type: "text", list: "bulk-unit-options" },
      { k: "step", i: 9, label: "步长", type: "number" },
      { k: "low", i: 10, label: "低库存阈值", type: "number" },
      { k: "desc", i: 11, label: "商品描述", type: "text" },
      { k: "split", i: 13, label: "分装来源", type: "select" },
      { k: "per", i: 14, label: "每卷可拆", type: "number" }
    ];
    function makeBatchFill() {
      const out = {};
      BATCH_FIELDS.forEach((f) => {
        out[f.k] = { on: false, value: "" };
      });
      return out;
    }
    const batchFill = ref(makeBatchFill());
    const selectedCount = computed(() => selected.value.size);
    const allSelected = computed(() => rows.value.length > 0 && selected.value.size === rows.value.length);
    function isSelected(i) {
      return selected.value.has(i);
    }
    function toggleRow(i) {
      const next = new Set(selected.value);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      selected.value = next;
    }
    function toggleAll() {
      if (allSelected.value) selected.value = /* @__PURE__ */ new Set();
      else selected.value = new Set(rows.value.map((_, i) => i));
    }
    function clearSelection() {
      selected.value = /* @__PURE__ */ new Set();
    }
    function deleteSelected() {
      if (!selectedCount.value) return;
      const n = selectedCount.value;
      rows.value = rows.value.filter((_, i) => !selected.value.has(i));
      if (!rows.value.length) addRows(4, false);
      clearSelection();
      activeRow.value = -1;
      saveDraft();
      say("已删除 " + n + " 行");
    }
    function openBatchFill() {
      if (!selectedCount.value) return;
      batchFill.value = makeBatchFill();
      batchOpen.value = true;
    }
    function applyBatchFill() {
      const picked = BATCH_FIELDS.filter((f) => batchFill.value[f.k].on);
      if (!picked.length) {
        say("先勾一个要统一填的字段");
        return;
      }
      let n = 0;
      for (const i of selected.value) {
        const r = rows.value[i];
        if (!r) continue;
        picked.forEach((f) => {
          const v = String(batchFill.value[f.k].value == null ? "" : batchFill.value[f.k].value).trim();
          r[f.i] = v;
        });
        n++;
      }
      batchOpen.value = false;
      clearSelection();
      saveDraft();
      say("已把 " + picked.length + " 个字段填入 " + n + " 行");
    }
    watch(() => rows.value.length, (len) => {
      const next = new Set([...selected.value].filter((i) => i < len));
      if (next.size !== selected.value.size) selected.value = next;
      if (activeRow.value >= len) activeRow.value = -1;
    });
    const widths = ref(COLS.map((c) => c.w));
    const gridWidth = computed(() => widths.value.reduce((a, b) => a + b, 0));
    let colDrag = null;
    const saveState = ref("本机草稿");
    const toast = ref("");
    let toastTimer = null;
    const introOpen = ref(!(window.matchMedia && window.matchMedia("(max-width: 640px)").matches));
    const ledgerCats = ref([]);
    const ledgerProducts = ref([]);
    const categoryOptions = computed(() => {
      const set = /* @__PURE__ */ new Set();
      ledgerCats.value.forEach((v) => {
        if (String(v || "").trim()) set.add(String(v).trim());
      });
      rows.value.forEach((r) => {
        if (String(r[5] || "").trim()) set.add(String(r[5]).trim());
      });
      if (String(draft.value[5] || "").trim()) set.add(String(draft.value[5]).trim());
      return [...set].sort((a, b) => a.localeCompare(b, "zh-CN"));
    });
    const catOpen = ref(false);
    const catTarget = ref(null);
    const unitOpen = ref(false);
    const unitTarget = ref(null);
    const unitOptions = computed(() => {
      const set = new Set(UNITS.map((u) => u.v));
      ledgerProducts.value.forEach((p) => {
        if (p.unit) set.add(String(p.unit).trim());
      });
      rows.value.forEach((r) => {
        const v = String(r[8] || "").trim();
        if (v) set.add(v);
      });
      return [...set].filter(Boolean);
    });
    function splitOptionsFor(target) {
      const self = String(target && target[0] || "").trim();
      const set = /* @__PURE__ */ new Set();
      ledgerProducts.value.forEach((p) => {
        const n = String(p.name || "").trim();
        if (n && n !== self) set.add(n);
      });
      rows.value.forEach((r) => {
        const n = String(r[0] || "").trim();
        if (n && n !== self) set.add(n);
      });
      const cur = String(target && target[13] || "").trim();
      if (cur) set.add(cur);
      return [...set].sort((a, b) => a.localeCompare(b, "zh-CN"));
    }
    function restoreCats() {
      try {
        const arr = JSON.parse(localStorage.getItem(CAT_KEY) || "[]");
        if (Array.isArray(arr)) ledgerCats.value = arr.filter((x) => typeof x === "string");
      } catch (e) {
      }
    }
    function restoreProducts() {
      try {
        const arr = JSON.parse(localStorage.getItem(PROD_KEY) || "[]");
        if (Array.isArray(arr)) ledgerProducts.value = arr.filter((x) => x && x.name);
      } catch (e) {
      }
    }
    function openCatPicker(target) {
      catTarget.value = target;
      catOpen.value = true;
    }
    function chooseCat(v) {
      if (catTarget.value) catTarget.value[5] = v;
      catOpen.value = false;
      catTarget.value = null;
      nextTick(() => saveDraft());
    }
    function openUnitPicker(target) {
      unitTarget.value = target;
      unitOpen.value = true;
    }
    function chooseUnit(v) {
      if (unitTarget.value) {
        unitTarget.value[8] = v;
        const hit = UNITS.find((u) => u.v === v);
        if (hit && !String(unitTarget.value[9] || "").trim()) unitTarget.value[9] = String(hit.step);
      }
      unitOpen.value = false;
      unitTarget.value = null;
      nextTick(() => saveDraft());
    }
    function goBack() {
      let hasOpener = false;
      try {
        if (window.opener && !window.opener.closed) {
          hasOpener = true;
          window.opener.focus();
          window.close();
        }
      } catch (e) {
      }
      if (hasOpener) {
        setTimeout(() => {
          if (window.closed) return;
          if (window.history.length > 1) window.history.back();
          else location.replace("./");
        }, 140);
        return;
      }
      if (window.history.length > 1) {
        window.history.back();
        return;
      }
      location.replace("./");
    }
    const editorOpen = ref(false);
    const editIndex = ref(-1);
    const draft = ref(emptyRow());
    const editMeta = ref({});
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
      if (r && r.__imgMeta) out.__imgMeta = { ...r.__imgMeta };
      return out;
    }
    function metaOf(r) {
      if (!r.__imgMeta) r.__imgMeta = { original: "", preview: "", localRef: "" };
      return r.__imgMeta;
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
        if (!rows.value.some(rowHasContent)) {
          localStorage.removeItem(DRAFT_KEY);
          saveState.value = "空白草稿";
          return;
        }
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
        if (obj && Array.isArray(obj.rows) && (!obj.at || Date.now() - Number(obj.at) <= BULK_IMAGE_TTL_MS)) {
          rows.value = obj.rows.map(padRow);
        } else if (obj) {
          localStorage.removeItem(DRAFT_KEY);
        }
      } catch (e) {
      }
      const baseRows = window.matchMedia && window.matchMedia("(max-width: 640px)").matches ? 4 : 8;
      if (!rows.value.length) addRows(baseRows, false);
      else if (rows.value.length < Math.min(4, baseRows)) addRows(Math.min(4, baseRows) - rows.value.length, false);
    }
    function addRows(n = 1, scroll = true) {
      for (let i = 0; i < n; i++) rows.value.push(emptyRow());
      if (scroll) {
        nextTick(() => {
          if (gridEl.value) gridEl.value.scrollTop = gridEl.value.scrollHeight;
        });
      }
    }
    function saveColWidths() {
      try {
        localStorage.setItem(COL_WIDTH_KEY, JSON.stringify(widths.value));
      } catch (e) {
      }
    }
    function restoreColWidths() {
      try {
        const raw = localStorage.getItem(COL_WIDTH_KEY);
        const arr = raw ? JSON.parse(raw) : null;
        if (!Array.isArray(arr) || arr.length !== COLS.length) return;
        widths.value = arr.map((v, i) => {
          const n = Number(v);
          const min = i === 0 ? 104 : 44;
          return Number.isFinite(n) ? Math.max(min, Math.min(520, Math.round(n))) : COLS[i].w;
        });
      } catch (e) {
      }
    }
    function resetColWidth(ci) {
      widths.value[ci] = COLS[ci].w;
      saveColWidths();
    }
    function startColResize(e, ci) {
      if (e.button != null && e.button !== 0) return;
      e.preventDefault();
      colDrag = { ci, startX: e.clientX, startW: widths.value[ci] };
      window.addEventListener("pointermove", onColResize);
      window.addEventListener("pointerup", stopColResize);
      window.addEventListener("pointercancel", stopColResize);
      document.body.classList.add("col-resizing");
    }
    function onColResize(e) {
      if (!colDrag) return;
      const min = colDrag.ci === 0 ? 104 : 44;
      const next = Math.round(colDrag.startW + (e.clientX - colDrag.startX));
      widths.value[colDrag.ci] = Math.max(min, Math.min(520, next));
    }
    function stopColResize() {
      if (!colDrag) return;
      colDrag = null;
      window.removeEventListener("pointermove", onColResize);
      window.removeEventListener("pointerup", stopColResize);
      window.removeEventListener("pointercancel", stopColResize);
      document.body.classList.remove("col-resizing");
      saveColWidths();
    }
    function dropEmpty() {
      clearSelection();
      activeRow.value = -1;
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
    function rowShowsHints(r) {
      if (rowHasContent(r)) return true;
      return dataRows.value.length === 0 && rows.value[0] === r;
    }
    function phFor(r, c) {
      return rowShowsHints(r) ? c.ph : "";
    }
    const errorRows = computed(() => dataRows.value.filter((r) => errorsOf(r).length));
    const stats = computed(() => ({
      rows: dataRows.value.length,
      bad: errorRows.value.length,
      img: statsImgCount(),
      split: dataRows.value.filter((r) => String(r[13] || "").trim()).length
    }));
    function rowError(r) {
      return errorsOf(r)[0] || "";
    }
    function imgUrl(v) {
      const s = String(v || "").trim();
      return /^(https?:\/\/|data:image\/)/i.test(s) ? s : "";
    }
    function imgPreview(r) {
      const meta = r && r.__imgMeta;
      if (meta && meta.preview) return meta.preview;
      return imgUrl(r && r[12]);
    }
    function imgText(r) {
      const v = String(r && r[12] || "").trim();
      return isBulkImageRef(v) || /^data:image\//i.test(v) ? "" : v;
    }
    function rowHasImg(r) {
      return !!imgPreview(r) || isBulkImageRef(r && r[12]);
    }
    function statsImgCount() {
      return dataRows.value.filter((r) => rowHasImg(r)).length;
    }
    function imgBroken(e) {
      e.target.style.display = "none";
    }
    function imgActionTitle(r) {
      if (!imgPreview(r)) return "上传一张商品主图";
      const meta = r && r.__imgMeta;
      return meta && meta.original || String(r[12] || "").startsWith("data:image") ? "重新裁剪这张主图" : "换一张商品主图";
    }
    const cropOpen = ref(false);
    const cropSrc = ref("");
    const cropBusy = ref(false);
    const fileEl = ref(null);
    const batchFileEl = ref(null);
    const batchBusy = ref(false);
    const batchChoiceOpen = ref(false);
    const batchQueue = ref(null);
    let fileTarget = null;
    let cropTarget = null;
    function pickImageFor(target) {
      if (cropBusy.value) return;
      fileTarget = target;
      if (fileEl.value) {
        fileEl.value.value = "";
        fileEl.value.click();
      }
    }
    function readFileAsDataUrl(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("read-failed"));
        reader.onload = (ev) => resolve(ev.target.result);
        reader.readAsDataURL(file);
      });
    }
    async function onImageFile(e) {
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!f || !fileTarget) return;
      if (!/^image\//.test(f.type)) {
        say("请选择图片文件");
        return;
      }
      try {
        const dataUrl = await readFileAsDataUrl(f);
        const target = fileTarget;
        target.meta.original = dataUrl;
        cropTarget = target;
        cropSrc.value = dataUrl;
        cropOpen.value = true;
      } catch (err) {
        say("这张图读不出来，换一张试试");
      } finally {
        fileTarget = null;
      }
    }
    function pickForRow(r) {
      pickImageFor({ row: r, meta: metaOf(r) });
    }
    function pickForDraft() {
      pickImageFor({ row: draft.value, meta: editMeta.value });
    }
    async function cropCurrentForRow(r) {
      const meta = metaOf(r);
      const preview = imgPreview(r);
      let src = meta.original || (preview.startsWith("data:image") ? preview : "");
      if (!src && isBulkImageRef(r[12])) {
        const rec = await getBulkImage(r[12]);
        if (rec) {
          src = rec.original || rec.dataUrl;
          meta.original = src;
        }
      }
      if (!src) {
        pickForRow(r);
        return;
      }
      cropTarget = { row: r, meta };
      cropSrc.value = src;
      cropOpen.value = true;
    }
    async function cropCurrentForDraft() {
      if (!draftCanRecrop.value) {
        pickForDraft();
        return;
      }
      const meta = editMeta.value;
      let src = meta.original || draftPreview.value || imgUrl(draft.value[12]);
      if (!src && isBulkImageRef(draft.value[12])) {
        const rec = await getBulkImage(draft.value[12]);
        if (rec) {
          src = rec.original || rec.dataUrl;
          meta.original = src;
        }
      }
      if (!src) {
        pickForDraft();
        return;
      }
      cropTarget = { row: draft.value, meta };
      cropSrc.value = src;
      cropOpen.value = true;
    }
    async function onCropConfirm(r) {
      const target = cropTarget;
      if (!target) {
        cropOpen.value = false;
        return;
      }
      const meta = target.meta;
      const original = meta.original || cropSrc.value || r.dataUrl;
      meta.original = original;
      meta.preview = r.dataUrl;
      cropBusy.value = true;
      try {
        if (HOST_ENABLED) {
          try {
            const url = await uploadToImgHost(r.blob);
            target.row[12] = url;
            meta.preview = url;
            meta.localRef = "";
            say("已裁剪 " + r.width + "×" + r.height + "，已传图床");
            return;
          } catch (err) {
            say("图床没传上，先存本机 4:3 图");
          }
        }
        const saved = await putBulkImage({ dataUrl: r.dataUrl, original, width: r.width, height: r.height });
        target.row[12] = saved.ref;
        meta.localRef = saved.ref;
        meta.preview = r.dataUrl;
        if (!HOST_ENABLED) say("已裁剪 " + r.width + "×" + r.height + "，图片暂存在本机");
      } catch (err) {
        say("图片暂存失败，换一张或先导出 Excel");
      } finally {
        cropBusy.value = false;
        cropOpen.value = false;
        cropTarget = null;
        cropSrc.value = "";
      }
    }
    function pickBatchImages() {
      if (batchBusy.value) return;
      if (batchFileEl.value) {
        batchFileEl.value.value = "";
        batchFileEl.value.click();
      }
    }
    function batchStartIndex() {
      if (activeRow.value >= 0 && activeRow.value < rows.value.length) return activeRow.value;
      const blank = rows.value.findIndex((r) => !rowHasContent(r));
      return blank >= 0 ? blank : rows.value.length;
    }
    function imageConflictsFrom(start) {
      const out = [];
      for (let i = Math.max(0, start); i < rows.value.length; i++) {
        if (rowHasImg(rows.value[i])) out.push(i);
      }
      return out;
    }
    function ensureRowsFor(target) {
      while (rows.value.length <= target) rows.value.push(emptyRow());
    }
    function batchTargets(start, count, skipFilled) {
      const out = [];
      let i = Math.max(0, start);
      if (!skipFilled) {
        for (let k = 0; k < count; k++) {
          ensureRowsFor(i);
          out.push(i++);
        }
        return out;
      }
      while (out.length < count) {
        ensureRowsFor(i);
        if (!rowHasImg(rows.value[i])) out.push(i);
        i++;
      }
      return out;
    }
    function loadImage(src) {
      return new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error("image-load-failed"));
        im.src = src;
      });
    }
    function canvasToBlob(cv) {
      return new Promise((resolve, reject) => {
        cv.toBlob((b) => b ? resolve(b) : reject(new Error("blob-failed")), "image/jpeg", 0.84);
      });
    }
    async function centerCropImage(src) {
      const img = await loadImage(src);
      const nw = img.naturalWidth || 1;
      const nh = img.naturalHeight || 1;
      let sw = nw;
      let sh = Math.round(sw / IMG_ASPECT);
      if (sh > nh) {
        sh = nh;
        sw = Math.round(sh * IMG_ASPECT);
      }
      const sx = Math.round((nw - sw) / 2);
      const sy = Math.round((nh - sh) / 2);
      const cv = document.createElement("canvas");
      cv.width = 600;
      cv.height = 450;
      const ctx = cv.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
      return {
        blob: await canvasToBlob(cv),
        dataUrl: cv.toDataURL("image/jpeg", 0.84),
        width: cv.width,
        height: cv.height
      };
    }
    async function assignBatchImage(row, original, out) {
      const meta = metaOf(row);
      if (HOST_ENABLED) {
        try {
          const url = await uploadToImgHost(out.blob);
          row[12] = url;
          meta.original = original;
          meta.preview = url;
          meta.localRef = "";
          return "host";
        } catch (e) {
        }
      }
      const saved = await putBulkImage({
        dataUrl: out.dataUrl,
        original,
        width: out.width,
        height: out.height
      });
      row[12] = saved.ref;
      meta.original = original;
      meta.preview = out.dataUrl;
      meta.localRef = saved.ref;
      return "local";
    }
    async function runBatchImages(files, targets) {
      if (batchBusy.value) return;
      batchBusy.value = true;
      let ok = 0;
      let failed = 0;
      let localCount = 0;
      let cursor = 0;
      try {
        for (let i = 0; i < files.length; i++) {
          say("正在按顺序配图 " + (i + 1) + "/" + files.length + "…");
          try {
            const original = await readFileAsDataUrl(files[i]);
            const out = await centerCropImage(original);
            const mode = await assignBatchImage(rows.value[targets[cursor]], original, out);
            if (mode === "local") localCount++;
            cursor++;
            ok++;
          } catch (err) {
            failed++;
          }
        }
        saveDraft();
        const bits = ["已按顺序配好 " + ok + " 张"];
        if (localCount) bits.push(localCount + " 张暂存在本机");
        if (failed) bits.push(failed + " 张没读出来");
        say(bits.join("，") + "；点行首「⋯」可逐张重裁");
      } finally {
        batchBusy.value = false;
      }
    }
    function onBatchFiles(e) {
      const list = Array.from(e.target.files || []).filter((f) => /^image\//.test(f.type || ""));
      e.target.value = "";
      if (!list.length) {
        say("这次没选到图片");
        return;
      }
      if (batchBusy.value) return;
      list.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "zh-CN", { numeric: true }));
      const start = batchStartIndex();
      const conflicts = imageConflictsFrom(start);
      if (conflicts.length) {
        batchQueue.value = { files: list, start, conflicts };
        batchChoiceOpen.value = true;
        return;
      }
      runBatchImages(list, batchTargets(start, list.length, false));
    }
    function batchSkipExisting() {
      const q = batchQueue.value;
      batchChoiceOpen.value = false;
      if (!q) return;
      batchQueue.value = null;
      runBatchImages(q.files, batchTargets(q.start, q.files.length, true));
    }
    function batchOverwriteExisting() {
      const q = batchQueue.value;
      batchChoiceOpen.value = false;
      if (!q) return;
      batchQueue.value = null;
      runBatchImages(q.files, batchTargets(q.start, q.files.length, false));
    }
    function cancelBatchChoice() {
      batchChoiceOpen.value = false;
      batchQueue.value = null;
    }
    function cropDraftFrom(src) {
      if (!src) return;
      cropTarget = { row: draft.value, meta: editMeta.value };
      cropSrc.value = src;
      cropOpen.value = true;
    }
    function clearDraftImage() {
      draft.value[12] = "";
      editMeta.value = { original: "", preview: "", localRef: "" };
    }
    function onImgInput(e, r, meta) {
      const v = String(e.target.value || "").trim();
      r[12] = v;
      meta.original = "";
      meta.localRef = "";
      meta.preview = imgUrl(v);
    }
    async function hydrateLocalImages(canClearMissing = true) {
      let expired = 0;
      const tasks = rows.value.map(async (r, index) => {
        if (!isBulkImageRef(r[12])) return;
        const rec = await getBulkImage(r[12]);
        if (!rec || !rec.dataUrl) {
          if (canClearMissing && rows.value[index] && rows.value[index][12] === r[12]) {
            rows.value[index][12] = "";
            rows.value[index].__imgMeta = { original: "", preview: "", localRef: "" };
            expired++;
          }
          return;
        }
        const meta = metaOf(rows.value[index] || r);
        meta.preview = rec.dataUrl;
        meta.original = rec.original || rec.dataUrl;
        meta.localRef = r[12];
        if (rows.value[index]) {
          const next = rows.value[index].slice();
          next.__imgMeta = { ...meta };
          rows.value[index] = next;
        }
      });
      await Promise.all(tasks);
      if (expired) {
        saveDraft();
        say("有 " + expired + " 张本地暂存图超过 6 小时，已清理");
      }
    }
    async function clearLocalCache() {
      const ok = typeof window.confirm === "function" ? window.confirm("会清掉批量工具的本地草稿和暂存图片（最多保留 6 小时），不动账本数据。继续？") : true;
      if (!ok) return;
      try {
        localStorage.removeItem(DRAFT_KEY);
        localStorage.removeItem(HANDOFF_KEY);
      } catch (e) {
      }
      await clearBulkImages();
      rows.value = [];
      addRows(window.matchMedia && window.matchMedia("(max-width: 640px)").matches ? 4 : 8, false);
      saveState.value = "本地缓存已清理";
      say("已清理本地草稿和暂存图片");
    }
    function editRow(i) {
      activeRow.value = i;
      editIndex.value = i;
      draft.value = [...rows.value[i]];
      editMeta.value = { ...metaOf(rows.value[i]) };
      editorOpen.value = true;
    }
    function saveEditor() {
      if (editIndex.value < 0) return;
      const next = padRow(draft.value);
      next.__imgMeta = { ...editMeta.value };
      rows.value[editIndex.value] = next;
      editMeta.value = {};
      editorOpen.value = false;
      editIndex.value = -1;
      activeRow.value = -1;
    }
    function duplicateRow() {
      if (editIndex.value < 0) return;
      const copy = padRow(rows.value[editIndex.value]);
      copy.__imgMeta = { ...metaOf(rows.value[editIndex.value]) };
      rows.value.splice(editIndex.value + 1, 0, copy);
      clearSelection();
      editorOpen.value = false;
      say("已复制一行，接着改");
    }
    function deleteRow() {
      if (editIndex.value < 0) return;
      const gone = rows.value[editIndex.value];
      if (gone && isBulkImageRef(gone[12])) deleteBulkImages([gone[12]]);
      rows.value.splice(editIndex.value, 1);
      clearSelection();
      activeRow.value = -1;
      if (!rows.value.length) addRows(4, false);
      editorOpen.value = false;
      editIndex.value = -1;
      say("这一行已删除");
    }
    const draftErrors = computed(() => errorsOf(draft.value));
    const draftPreview = computed(() => editMeta.value && editMeta.value.preview || imgUrl(draft.value[12]));
    const draftCanRecrop = computed(() => !!(editMeta.value.original || (draftPreview.value || "").startsWith("data:image")));
    const draftImgText = computed({
      get: () => imgText(draft.value),
      set: (v) => {
        const t = String(v || "").trim();
        draft.value[12] = t;
        const m = editMeta.value;
        m.original = "";
        m.localRef = "";
        m.preview = imgUrl(t);
      }
    });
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
    async function downloadTemplate() {
      try {
        const bytes = await buildImportTemplateXlsx();
        downloadBlob(IMPORT_TEMPLATE_XLSX_NAME, bytes, XLSX_MIME);
        say("模板已下载：15 列 + 4 条示例；最右列是示例图，导入时不用填");
      } catch (e) {
        downloadBlob("83摊盈助手-商品导入模板-含示例.csv", new Blob([templateCSV()], { type: "text/csv;charset=utf-8" }));
        say("示例图生成失败，已改下文字版模板；照着 15 列填即可");
      }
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
      let localImgs = 0;
      const data = dataRows.value.map((r) => {
        const row = trimRow(r);
        if (isBulkImageRef(row[12])) {
          row[12] = "";
          localImgs++;
        }
        return row;
      });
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
      if (!silent) say("已导出 " + data.length + " 行 Excel" + (localImgs ? "；" + localImgs + " 张本机图没写进表格，送回账本才会带上" : "，回账本「导入商品」选它"));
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
          window.opener.postMessage({ type: "83-bulk-import", rows: data, at: payload.at, host: HOST_ENABLED }, location.origin);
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
        location.replace("./?open=import");
      }
    }
    onMounted(async () => {
      restoreColWidths();
      restoreCats();
      restoreProducts();
      const cleaned = await cleanupBulkImages();
      restoreDraft();
      await hydrateLocalImages(cleaned >= 0);
      document.addEventListener("keydown", onKey);
      window.addEventListener("storage", onCatStorage);
    });
    onBeforeUnmount(() => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("storage", onCatStorage);
      stopColResize();
      clearTimeout(saveTimer);
      clearTimeout(toastTimer);
    });
    function onCatStorage(e) {
      if (e.key === CAT_KEY) restoreCats();
      if (e.key === PROD_KEY) restoreProducts();
      if (e.key === DRAFT_KEY && !e.newValue) {
        clearTimeout(saveTimer);
        rows.value = [];
        selected.value = [];
        editorOpen.value = false;
        pasteOpen.value = false;
        const baseRows = window.matchMedia && window.matchMedia("(max-width: 640px)").matches ? 4 : 8;
        addRows(baseRows, false);
        saveState.value = "已导入账本，缓存已清";
        say("已导入账本，这一页的旧草稿和暂存图都清掉了");
      }
    }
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
          createBaseVNode("button", {
            class: "back-link",
            type: "button",
            "aria-label": "返回上一页",
            onClick: goBack
          }, [
            createVNode(_sfc_main$1, {
              name: "back",
              size: 15
            }),
            _cache[30] || (_cache[30] = createBaseVNode("span", null, "返回", -1))
          ]),
          createBaseVNode("div", _hoisted_3, [
            createVNode(BrandMark, { size: 30 }),
            _cache[31] || (_cache[31] = createBaseVNode("span", null, [
              createBaseVNode("b", null, "批量录入商品"),
              createBaseVNode("small", null, "83摊盈助手 · 商品导入前置页")
            ], -1))
          ]),
          _cache[32] || (_cache[32] = createBaseVNode("span", { class: "col-badge" }, "15 列对齐", -1))
        ]),
        createBaseVNode("main", _hoisted_4, [
          createBaseVNode("section", _hoisted_5, [
            createBaseVNode("div", _hoisted_6, [
              createBaseVNode("div", _hoisted_7, [
                _cache[33] || (_cache[33] = createBaseVNode("span", { class: "eyebrow" }, [
                  createBaseVNode("i"),
                  createTextVNode("商品多的时候，别再一款一款点新增")
                ], -1)),
                createBaseVNode("button", {
                  class: "intro-toggle",
                  type: "button",
                  "aria-expanded": introOpen.value,
                  onClick: _cache[0] || (_cache[0] = ($event) => introOpen.value = !introOpen.value)
                }, [
                  createTextVNode(toDisplayString(introOpen.value ? "收起教程" : "图文教程") + " ", 1),
                  createVNode(_sfc_main$1, {
                    name: "down",
                    size: 12,
                    class: normalizeClass({ flip: introOpen.value })
                  }, null, 8, ["class"])
                ], 8, _hoisted_8)
              ]),
              _cache[37] || (_cache[37] = createBaseVNode("h1", null, [
                createTextVNode("在表里一次填几十款，"),
                createBaseVNode("br", { class: "br-pc" }),
                createTextVNode("填完直接送回账本。")
              ], -1)),
              withDirectives(createBaseVNode("p", null, "列名、顺序和「商品导入」一模一样，不用记字段。能从 Excel 粘贴，也能导入现成表格；图片链接填上就能预览。", 512), [
                [vShow, introOpen.value]
              ]),
              createBaseVNode("div", _hoisted_9, [
                createBaseVNode("button", {
                  class: "btn primary",
                  type: "button",
                  onClick: _cache[1] || (_cache[1] = ($event) => addRows(10))
                }, [
                  createVNode(_sfc_main$1, {
                    name: "plus",
                    size: 15
                  }),
                  _cache[34] || (_cache[34] = createTextVNode("一次加 10 行 ", -1))
                ]),
                createBaseVNode("button", {
                  class: "btn",
                  type: "button",
                  onClick: _cache[2] || (_cache[2] = ($event) => pasteOpen.value = true)
                }, [
                  createVNode(_sfc_main$1, {
                    name: "list",
                    size: 15
                  }),
                  _cache[35] || (_cache[35] = createTextVNode("从 Excel 粘贴 ", -1))
                ]),
                createBaseVNode("label", _hoisted_10, [
                  createVNode(_sfc_main$1, {
                    name: "upload",
                    size: 15
                  }),
                  _cache[36] || (_cache[36] = createTextVNode("导入表格 ", -1)),
                  createBaseVNode("input", {
                    type: "file",
                    accept: ".xlsx,.xls,.csv,text/csv",
                    onChange: onFile
                  }, null, 32)
                ])
              ])
            ]),
            createBaseVNode("div", _hoisted_11, [
              createBaseVNode("div", _hoisted_12, [
                createBaseVNode("b", null, toDisplayString(stats.value.rows), 1),
                _cache[38] || (_cache[38] = createBaseVNode("span", null, "行有内容", -1))
              ]),
              createBaseVNode("div", {
                class: normalizeClass(["stat", { warn: stats.value.bad }])
              }, [
                createBaseVNode("b", null, toDisplayString(stats.value.bad), 1),
                _cache[39] || (_cache[39] = createBaseVNode("span", null, "行待补", -1))
              ], 2),
              createBaseVNode("div", _hoisted_13, [
                createBaseVNode("b", null, toDisplayString(stats.value.img), 1),
                _cache[40] || (_cache[40] = createBaseVNode("span", null, "张有主图", -1))
              ]),
              createBaseVNode("div", _hoisted_14, [
                createVNode(_sfc_main$1, {
                  name: "box",
                  size: 13
                }),
                _cache[41] || (_cache[41] = createTextVNode("数据只在这台设备的浏览器里，不上传", -1))
              ])
            ])
          ]),
          !dataRows.value.length ? (openBlock(), createElementBlock("div", _hoisted_15, [
            _cache[42] || (_cache[42] = createBaseVNode("div", null, [
              createBaseVNode("b", null, "全新空白？"),
              createBaseVNode("span", null, "先点「批量传图」把商品图按顺序放进来，再对着图片填名称、售价，不容易漏款。")
            ], -1)),
            createBaseVNode("button", {
              class: "btn sm primary",
              type: "button",
              disabled: batchBusy.value,
              onClick: pickBatchImages
            }, toDisplayString(batchBusy.value ? "正在配图…" : "先批量传图"), 9, _hoisted_16)
          ])) : createCommentVNode("", true),
          withDirectives(createBaseVNode("section", _hoisted_17, [
            _cache[44] || (_cache[44] = createStaticVNode('<div class="tut-head" data-v-a7e421b0><b data-v-a7e421b0>六步走完，几十款商品一次进账本</b><span data-v-a7e421b0>每步配了示意图，照着点就行</span></div><div class="tut-grid" data-v-a7e421b0><div class="tut-card" data-v-a7e421b0><svg viewBox="0 0 120 64" aria-hidden="true" data-v-a7e421b0><rect x="6" y="14" width="30" height="30" rx="6" fill="var(--jade-soft)" data-v-a7e421b0></rect><path d="M12 36l7-8 5 5 4-4 6 7z" fill="var(--jade)" data-v-a7e421b0></path><circle cx="27" cy="22" r="3" fill="var(--amber)" data-v-a7e421b0></circle><rect x="42" y="14" width="30" height="30" rx="6" fill="var(--jade-soft)" data-v-a7e421b0></rect><path d="M48 36l7-8 5 5 4-4 6 7z" fill="var(--jade)" data-v-a7e421b0></path><circle cx="63" cy="22" r="3" fill="var(--amber)" data-v-a7e421b0></circle><rect x="78" y="14" width="30" height="30" rx="6" fill="none" stroke="var(--jade)" stroke-dasharray="4 3" data-v-a7e421b0></rect><path d="M93 22v14M86 29h14" stroke="var(--jade)" stroke-width="2.4" stroke-linecap="round" data-v-a7e421b0></path><text x="60" y="58" text-anchor="middle" font-size="8" fill="var(--mute)" data-v-a7e421b0>按顺序选多张图</text></svg><em data-v-a7e421b0>1</em><b data-v-a7e421b0>先批量传图</b><small data-v-a7e421b0>空白开局时点「批量传图」，按顺序选几十张商品图，自动一行配一张，对着图填不容易漏款。</small></div><div class="tut-card" data-v-a7e421b0><svg viewBox="0 0 120 64" aria-hidden="true" data-v-a7e421b0><rect x="6" y="12" width="34" height="34" rx="4" fill="none" stroke="var(--mute)" data-v-a7e421b0></rect><path d="M6 23h34M6 34h34M17 12v34M28 12v34" stroke="var(--mute)" stroke-width="1" data-v-a7e421b0></path><path d="M46 29h16m0 0l-5-5m5 5l-5 5" stroke="var(--jade)" stroke-width="2.4" fill="none" stroke-linecap="round" data-v-a7e421b0></path><rect x="68" y="12" width="46" height="34" rx="4" fill="var(--jade-soft)" data-v-a7e421b0></rect><path d="M68 23h46M68 34h46" stroke="var(--jade)" stroke-width="1" data-v-a7e421b0></path><rect x="72" y="15" width="18" height="5" rx="2" fill="var(--jade)" data-v-a7e421b0></rect><rect x="72" y="26" width="24" height="5" rx="2" fill="var(--jade)" opacity=".6" data-v-a7e421b0></rect><rect x="72" y="37" width="14" height="5" rx="2" fill="var(--jade)" opacity=".6" data-v-a7e421b0></rect><text x="60" y="58" text-anchor="middle" font-size="8" fill="var(--mute)" data-v-a7e421b0>Excel 整块粘进来</text></svg><em data-v-a7e421b0>2</em><b data-v-a7e421b0>粘贴或导入表格</b><small data-v-a7e421b0>从 Excel 选一整块复制，点「从 Excel 粘贴」自动分列；或「导入表格」读现成 xlsx/csv，列名顺序和商品导入一致。</small></div><div class="tut-card" data-v-a7e421b0><svg viewBox="0 0 120 64" aria-hidden="true" data-v-a7e421b0><rect x="6" y="16" width="26" height="26" rx="5" fill="var(--jade-soft)" data-v-a7e421b0></rect><path d="M11 34l6-7 4 4 3-3 5 6z" fill="var(--jade)" data-v-a7e421b0></path><rect x="38" y="18" width="40" height="9" rx="3" fill="none" stroke="var(--clay)" stroke-width="1.6" data-v-a7e421b0></rect><rect x="38" y="31" width="26" height="9" rx="3" fill="none" stroke="var(--mute)" data-v-a7e421b0></rect><rect x="84" y="18" width="30" height="22" rx="4" fill="var(--card)" stroke="var(--line)" data-v-a7e421b0></rect><path d="M90 25h18M90 31h12" stroke="var(--mute)" stroke-width="1.4" data-v-a7e421b0></path><text x="60" y="58" text-anchor="middle" font-size="8" fill="var(--mute)" data-v-a7e421b0>红框＝还缺名称/售价</text></svg><em data-v-a7e421b0>3</em><b data-v-a7e421b0>补名称和售价</b><small data-v-a7e421b0>红框行是待补行，点行首「⋯」单独改；图片链接填上即预览。名称、售价填齐红框就消失。</small></div><div class="tut-card" data-v-a7e421b0><svg viewBox="0 0 120 64" aria-hidden="true" data-v-a7e421b0><rect x="8" y="14" width="10" height="10" rx="2" fill="var(--jade)" data-v-a7e421b0></rect><path d="M10 19l3 3 5-6" stroke="#fff" stroke-width="1.8" fill="none" data-v-a7e421b0></path><rect x="8" y="28" width="10" height="10" rx="2" fill="var(--jade)" data-v-a7e421b0></rect><path d="M10 33l3 3 5-6" stroke="#fff" stroke-width="1.8" fill="none" data-v-a7e421b0></path><rect x="8" y="42" width="10" height="10" rx="2" fill="none" stroke="var(--mute)" data-v-a7e421b0></rect><path d="M24 19h20M24 33h20M24 47h20" stroke="var(--line)" stroke-width="3" data-v-a7e421b0></path><rect x="52" y="12" width="60" height="34" rx="6" fill="var(--card)" stroke="var(--jade)" data-v-a7e421b0></rect><rect x="58" y="19" width="30" height="6" rx="2" fill="var(--jade-soft)" data-v-a7e421b0></rect><rect x="58" y="29" width="40" height="6" rx="2" fill="var(--jade-soft)" data-v-a7e421b0></rect><rect x="58" y="39" width="22" height="4" rx="2" fill="var(--jade)" data-v-a7e421b0></rect><text x="60" y="58" text-anchor="middle" font-size="8" fill="var(--mute)" data-v-a7e421b0>勾选后一次填多行</text></svg><em data-v-a7e421b0>4</em><b data-v-a7e421b0>勾选＋批量填入</b><small data-v-a7e421b0>勾上多行点「批量填入」，分类、单位、售价、描述一次写进所有选中行，不用逐行点。</small></div><div class="tut-card" data-v-a7e421b0><svg viewBox="0 0 120 64" aria-hidden="true" data-v-a7e421b0><rect x="8" y="14" width="32" height="14" rx="7" fill="var(--jade-soft)" data-v-a7e421b0></rect><text x="13" y="24" font-size="8" fill="var(--jade)" data-v-a7e421b0>分类</text><path d="M33 19l3 3 3-3" stroke="var(--jade)" stroke-width="1.6" fill="none" data-v-a7e421b0></path><rect x="44" y="14" width="32" height="14" rx="7" fill="var(--jade-soft)" data-v-a7e421b0></rect><text x="49" y="24" font-size="8" fill="var(--jade)" data-v-a7e421b0>单位</text><path d="M69 19l3 3 3-3" stroke="var(--jade)" stroke-width="1.6" fill="none" data-v-a7e421b0></path><rect x="80" y="14" width="32" height="14" rx="7" fill="var(--jade-soft)" data-v-a7e421b0></rect><text x="85" y="24" font-size="8" fill="var(--jade)" data-v-a7e421b0>分装</text><path d="M105 19l3 3 3-3" stroke="var(--jade)" stroke-width="1.6" fill="none" data-v-a7e421b0></path><path d="M24 34v8M60 34v8M96 34v8" stroke="var(--line)" stroke-width="1.6" data-v-a7e421b0></path><rect x="14" y="42" width="20" height="8" rx="3" fill="var(--line)" data-v-a7e421b0></rect><rect x="50" y="42" width="20" height="8" rx="3" fill="var(--line)" data-v-a7e421b0></rect><rect x="86" y="42" width="20" height="8" rx="3" fill="var(--line)" data-v-a7e421b0></rect><text x="60" y="60" text-anchor="middle" font-size="8" fill="var(--mute)" data-v-a7e421b0>下拉统一选，可整列批量</text></svg><em data-v-a7e421b0>5</em><b data-v-a7e421b0>分类／单位／分装</b><small data-v-a7e421b0>每行都有下拉：分类、单位、步长、分装母商品。配合批量填入可整列统一，散卖/整卷关系也能带上。</small></div><div class="tut-card" data-v-a7e421b0><svg viewBox="0 0 120 64" aria-hidden="true" data-v-a7e421b0><rect x="6" y="14" width="40" height="30" rx="4" fill="var(--jade-soft)" data-v-a7e421b0></rect><path d="M6 24h40M6 34h40" stroke="var(--jade)" stroke-width="1" data-v-a7e421b0></path><path d="M52 29h16m0 0l-5-5m5 5l-5 5" stroke="var(--jade)" stroke-width="2.4" fill="none" stroke-linecap="round" data-v-a7e421b0></path><rect x="74" y="10" width="38" height="38" rx="6" fill="var(--card)" stroke="var(--jade)" stroke-width="1.6" data-v-a7e421b0></rect><path d="M82 20h22M82 28h22M82 36h14" stroke="var(--mute)" stroke-width="1.4" data-v-a7e421b0></path><circle cx="106" cy="42" r="8" fill="var(--jade)" data-v-a7e421b0></circle><path d="M102 42l3 3 5-6" stroke="#fff" stroke-width="2" fill="none" data-v-a7e421b0></path><text x="60" y="60" text-anchor="middle" font-size="8" fill="var(--mute)" data-v-a7e421b0>预览确认后落账本</text></svg><em data-v-a7e421b0>6</em><b data-v-a7e421b0>送去账本导入</b><small data-v-a7e421b0>点「送去账本导入」自动打开商品导入并带上这份表，预览无误确认即入库；草稿自动存，重开页面还在。</small></div></div>', 2)),
            createBaseVNode("div", _hoisted_18, [
              createVNode(_sfc_main$1, {
                name: "box",
                size: 13
              }),
              _cache[43] || (_cache[43] = createTextVNode("表和暂存图只存在这台设备的浏览器里（草稿＋6 小时暂存图），不上传；「清理本地缓存」只清草稿不动账本。", -1))
            ])
          ], 512), [
            [vShow, introOpen.value]
          ]),
          createBaseVNode("section", _hoisted_19, [
            createBaseVNode("div", _hoisted_20, [
              createBaseVNode("div", _hoisted_21, [
                _cache[45] || (_cache[45] = createBaseVNode("b", null, "商品清单", -1)),
                createBaseVNode("span", null, toDisplayString(saveState.value) + " · 空行不会导出", 1)
              ]),
              createBaseVNode("div", _hoisted_22, [
                createBaseVNode("button", {
                  class: normalizeClass(["btn sm", { primary: !stats.value.rows }]),
                  type: "button",
                  disabled: batchBusy.value,
                  onClick: pickBatchImages
                }, [
                  createVNode(_sfc_main$1, {
                    name: "upload",
                    size: 13
                  }),
                  createTextVNode(toDisplayString(batchBusy.value ? "正在配图…" : "批量传图"), 1)
                ], 10, _hoisted_23),
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: downloadTemplate
                }, "下载模板"),
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: _cache[3] || (_cache[3] = ($event) => exportXlsx(false))
                }, "导出 Excel"),
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  title: "清掉本地草稿和暂存图片，不动账本",
                  onClick: clearLocalCache
                }, "清理本地缓存"),
                createBaseVNode("button", {
                  class: "btn sm primary",
                  type: "button",
                  disabled: sending.value,
                  onClick: sendToLedger
                }, toDisplayString(sending.value ? "正在送回…" : "送去账本导入"), 9, _hoisted_24)
              ])
            ]),
            createBaseVNode("div", _hoisted_25, [
              _cache[48] || (_cache[48] = createBaseVNode("span", null, [
                createBaseVNode("i", { class: "dot jade" }),
                createTextVNode("横向滑动看后面几列；拖表头右边调列宽，双击复位")
              ], -1)),
              stats.value.bad ? (openBlock(), createElementBlock("span", _hoisted_26, [
                _cache[46] || (_cache[46] = createBaseVNode("i", { class: "dot clay" }, null, -1)),
                createTextVNode(toDisplayString(stats.value.bad) + " 行待补，点行首「⋯」改", 1)
              ])) : (openBlock(), createElementBlock("span", _hoisted_27, [..._cache[47] || (_cache[47] = [
                createBaseVNode("i", { class: "dot jade" }, null, -1),
                createTextVNode("当前行都填对了", -1)
              ])]))
            ]),
            selectedCount.value ? (openBlock(), createElementBlock("div", _hoisted_28, [
              createBaseVNode("b", null, "已选 " + toDisplayString(selectedCount.value) + " 行", 1),
              createBaseVNode("button", {
                class: "btn sm primary",
                type: "button",
                onClick: openBatchFill
              }, "批量填入"),
              createBaseVNode("button", {
                class: "btn sm danger-ghost",
                type: "button",
                onClick: deleteSelected
              }, "删除选中"),
              createBaseVNode("button", {
                class: "btn sm",
                type: "button",
                onClick: clearSelection
              }, "取消选择")
            ])) : createCommentVNode("", true),
            createBaseVNode("datalist", _hoisted_29, [
              (openBlock(true), createElementBlock(Fragment, null, renderList(unitOptions.value, (u) => {
                return openBlock(), createElementBlock("option", {
                  key: u,
                  value: u
                }, null, 8, _hoisted_30);
              }), 128))
            ]),
            createBaseVNode("datalist", _hoisted_31, [
              (openBlock(true), createElementBlock(Fragment, null, renderList(categoryOptions.value, (name) => {
                return openBlock(), createElementBlock("option", {
                  key: name,
                  value: name
                }, null, 8, _hoisted_32);
              }), 128))
            ]),
            createBaseVNode("div", {
              ref_key: "gridEl",
              ref: gridEl,
              class: "grid-wrap"
            }, [
              createBaseVNode("table", {
                class: "grid",
                style: normalizeStyle({ width: gridWidth.value + "px" })
              }, [
                createBaseVNode("colgroup", null, [
                  (openBlock(), createElementBlock(Fragment, null, renderList(COLS, (c, ci) => {
                    return createBaseVNode("col", {
                      key: c.k,
                      style: normalizeStyle({ width: widths.value[ci] + "px" })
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
                        ci === 0 ? (openBlock(), createElementBlock("label", {
                          key: 0,
                          class: "row-check head",
                          title: "全选 / 取消全选",
                          onClick: _cache[4] || (_cache[4] = withModifiers(() => {
                          }, ["stop"]))
                        }, [
                          createBaseVNode("input", {
                            type: "checkbox",
                            checked: allSelected.value,
                            indeterminate: selectedCount.value > 0 && !allSelected.value,
                            onChange: toggleAll
                          }, null, 40, _hoisted_33)
                        ])) : createCommentVNode("", true),
                        createBaseVNode("span", null, [
                          createTextVNode(toDisplayString(c.label), 1),
                          c.req ? (openBlock(), createElementBlock("em", _hoisted_34, "*")) : createCommentVNode("", true)
                        ]),
                        createBaseVNode("i", {
                          class: "col-grip",
                          title: "拖动调整列宽，双击复位：" + c.label,
                          onPointerdown: withModifiers(($event) => startColResize($event, ci), ["stop", "prevent"]),
                          onDblclick: withModifiers(($event) => resetColWidth(ci), ["stop", "prevent"])
                        }, null, 40, _hoisted_35)
                      ], 6);
                    }), 64))
                  ])
                ]),
                createBaseVNode("tbody", null, [
                  (openBlock(true), createElementBlock(Fragment, null, renderList(rows.value, (r, ri) => {
                    return openBlock(), createElementBlock("tr", {
                      key: ri,
                      class: normalizeClass({ bad: rowHasContent(r) && errorsOf(r).length, sel: isSelected(ri), active: activeRow.value === ri }),
                      onFocusin: ($event) => activeRow.value = ri,
                      onClick: ($event) => activeRow.value = ri
                    }, [
                      createBaseVNode("td", {
                        class: normalizeClass(["name-cell", { "name-th": true }])
                      }, [
                        createBaseVNode("div", _hoisted_37, [
                          createBaseVNode("label", {
                            class: "row-check",
                            title: "选中这一行",
                            onClick: _cache[5] || (_cache[5] = withModifiers(() => {
                            }, ["stop"]))
                          }, [
                            createBaseVNode("input", {
                              type: "checkbox",
                              checked: isSelected(ri),
                              onChange: ($event) => toggleRow(ri)
                            }, null, 40, _hoisted_38)
                          ]),
                          createBaseVNode("span", _hoisted_39, toDisplayString(ri + 1), 1),
                          withDirectives(createBaseVNode("input", {
                            "onUpdate:modelValue": ($event) => r[0] = $event,
                            placeholder: phFor(r, COLS[0]),
                            autocomplete: "off"
                          }, null, 8, _hoisted_40), [
                            [vModelText, r[0]]
                          ]),
                          rowShowsHints(r) ? (openBlock(), createElementBlock("button", {
                            key: 0,
                            class: "row-more",
                            type: "button",
                            "aria-label": "编辑这一行",
                            onClick: ($event) => editRow(ri)
                          }, [
                            createVNode(_sfc_main$1, {
                              name: "dots",
                              size: 15
                            })
                          ], 8, _hoisted_41)) : createCommentVNode("", true)
                        ]),
                        rowHasContent(r) && rowError(r) ? (openBlock(), createElementBlock("span", _hoisted_42, toDisplayString(rowError(r)), 1)) : createCommentVNode("", true)
                      ]),
                      (openBlock(true), createElementBlock(Fragment, null, renderList(COLS.slice(1), (c) => {
                        return openBlock(), createElementBlock("td", {
                          key: c.k,
                          class: normalizeClass({ "img-td": c.k === "img" })
                        }, [
                          c.k === "img" ? (openBlock(), createElementBlock("div", _hoisted_43, [
                            createBaseVNode("input", {
                              value: imgText(r),
                              placeholder: phFor(r, c),
                              autocomplete: "off",
                              onInput: ($event) => onImgInput($event, r, metaOf(r))
                            }, null, 40, _hoisted_44),
                            createBaseVNode("button", {
                              class: normalizeClass(["thumb", { empty: !imgPreview(r) }]),
                              type: "button",
                              title: imgActionTitle(r),
                              onClick: ($event) => cropCurrentForRow(r)
                            }, [
                              imgPreview(r) ? (openBlock(), createElementBlock("img", {
                                key: 0,
                                src: imgPreview(r),
                                alt: "",
                                loading: "lazy",
                                onError: imgBroken
                              }, null, 40, _hoisted_46)) : (openBlock(), createBlock(_sfc_main$1, {
                                key: 1,
                                name: "upload",
                                size: 13
                              }))
                            ], 10, _hoisted_45)
                          ])) : c.k === "cat" ? (openBlock(), createElementBlock("div", _hoisted_47, [
                            withDirectives(createBaseVNode("input", {
                              "onUpdate:modelValue": ($event) => r[c.i] = $event,
                              list: "bulk-cat-options",
                              placeholder: phFor(r, c),
                              autocomplete: "off"
                            }, null, 8, _hoisted_48), [
                              [vModelText, r[c.i]]
                            ]),
                            rowShowsHints(r) ? (openBlock(), createElementBlock("button", {
                              key: 0,
                              class: "cat-pick",
                              type: "button",
                              title: "从商品库已有分类里选",
                              onClick: ($event) => openCatPicker(r)
                            }, [
                              createVNode(_sfc_main$1, {
                                name: "down",
                                size: 12
                              })
                            ], 8, _hoisted_49)) : createCommentVNode("", true)
                          ])) : c.k === "unit" ? (openBlock(), createElementBlock("div", _hoisted_50, [
                            withDirectives(createBaseVNode("input", {
                              "onUpdate:modelValue": ($event) => r[c.i] = $event,
                              list: "bulk-unit-options",
                              placeholder: phFor(r, c),
                              autocomplete: "off"
                            }, null, 8, _hoisted_51), [
                              [vModelText, r[c.i]]
                            ]),
                            createBaseVNode("button", {
                              class: "cat-pick",
                              type: "button",
                              title: "选常用单位，也可以直接手输",
                              onClick: ($event) => openUnitPicker(r)
                            }, [
                              createVNode(_sfc_main$1, {
                                name: "down",
                                size: 12
                              })
                            ], 8, _hoisted_52)
                          ])) : c.k === "split" ? withDirectives((openBlock(), createElementBlock("select", {
                            key: 3,
                            "onUpdate:modelValue": ($event) => r[c.i] = $event,
                            class: "cell-select",
                            title: c.hint
                          }, [
                            _cache[49] || (_cache[49] = createBaseVNode("option", { value: "" }, "不是分装", -1)),
                            (openBlock(true), createElementBlock(Fragment, null, renderList(splitOptionsFor(r), (n) => {
                              return openBlock(), createElementBlock("option", {
                                key: n,
                                value: n
                              }, toDisplayString(n), 9, _hoisted_54);
                            }), 128))
                          ], 8, _hoisted_53)), [
                            [vModelSelect, r[c.i]]
                          ]) : withDirectives((openBlock(), createElementBlock("input", {
                            key: 4,
                            "onUpdate:modelValue": ($event) => r[c.i] = $event,
                            placeholder: phFor(r, c),
                            inputmode: c.type === "number" ? "decimal" : "text",
                            autocomplete: "off"
                          }, null, 8, _hoisted_55)), [
                            [vModelText, r[c.i]]
                          ])
                        ], 2);
                      }), 128))
                    ], 42, _hoisted_36);
                  }), 128))
                ])
              ], 4)
            ], 512),
            createBaseVNode("div", _hoisted_56, [
              createBaseVNode("div", null, [
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: _cache[6] || (_cache[6] = ($event) => addRows(1))
                }, "+ 加一行"),
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: _cache[7] || (_cache[7] = ($event) => addRows(10))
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
          createBaseVNode("section", _hoisted_57, [
            createBaseVNode("div", _hoisted_58, [
              createVNode(_sfc_main$1, {
                name: "box",
                size: 18
              })
            ]),
            _cache[50] || (_cache[50] = createBaseVNode("div", null, [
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
          createBaseVNode("div", _hoisted_59, [
            createBaseVNode("header", _hoisted_60, [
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
            createBaseVNode("div", _hoisted_61, [
              createBaseVNode("div", _hoisted_62, [
                (openBlock(), createElementBlock(Fragment, null, renderList(COLS, (c) => {
                  return createBaseVNode("div", {
                    key: c.k,
                    class: normalizeClass(["edit-field", { wide: c.k === "name" || c.k === "desc" || c.k === "img" }])
                  }, [
                    createBaseVNode("label", null, [
                      createTextVNode(toDisplayString(c.label), 1),
                      c.req ? (openBlock(), createElementBlock("em", _hoisted_63, "*")) : createCommentVNode("", true)
                    ]),
                    c.k === "img" ? (openBlock(), createElementBlock("div", _hoisted_64, [
                      withDirectives(createBaseVNode("input", {
                        "onUpdate:modelValue": _cache[8] || (_cache[8] = ($event) => draftImgText.value = $event),
                        class: "img-url-in",
                        placeholder: "粘贴图片链接，或点「换一张」上传",
                        autocomplete: "off"
                      }, null, 512), [
                        [vModelText, draftImgText.value]
                      ]),
                      createBaseVNode("div", _hoisted_65, [
                        createBaseVNode("button", {
                          class: "btn sm",
                          type: "button",
                          onClick: pickForDraft
                        }, [
                          createVNode(_sfc_main$1, {
                            name: "upload",
                            size: 13
                          }),
                          createTextVNode(toDisplayString(draftPreview.value ? "换一张" : "上传主图"), 1)
                        ]),
                        draftCanRecrop.value ? (openBlock(), createElementBlock("button", {
                          key: 0,
                          class: "btn sm",
                          type: "button",
                          onClick: cropCurrentForDraft
                        }, [
                          createVNode(_sfc_main$1, {
                            name: "edit",
                            size: 13
                          }),
                          _cache[51] || (_cache[51] = createTextVNode("重新裁剪 ", -1))
                        ])) : createCommentVNode("", true),
                        draft.value[12] ? (openBlock(), createElementBlock("button", {
                          key: 1,
                          class: "btn sm danger-ghost",
                          type: "button",
                          onClick: clearDraftImage
                        }, "删除")) : createCommentVNode("", true)
                      ]),
                      editMeta.value.original || draftPreview.value ? (openBlock(), createElementBlock("div", _hoisted_66, [
                        editMeta.value.original ? (openBlock(), createElementBlock("button", {
                          key: 0,
                          class: "img-choice-item",
                          type: "button",
                          title: "用原图重新裁剪",
                          onClick: _cache[9] || (_cache[9] = ($event) => cropDraftFrom(editMeta.value.original))
                        }, [
                          createBaseVNode("img", {
                            src: editMeta.value.original,
                            alt: "原图"
                          }, null, 8, _hoisted_67),
                          _cache[52] || (_cache[52] = createBaseVNode("span", null, "原图 · 重裁", -1))
                        ])) : createCommentVNode("", true),
                        draftPreview.value ? (openBlock(), createElementBlock("div", _hoisted_68, [
                          createBaseVNode("img", {
                            src: draftPreview.value,
                            alt: "当前主图"
                          }, null, 8, _hoisted_69),
                          createBaseVNode("span", null, toDisplayString(editMeta.value.original ? "4:3 主图" : "链接预览"), 1)
                        ])) : createCommentVNode("", true)
                      ])) : createCommentVNode("", true),
                      !editMeta.value.original && draftPreview.value && !draftPreview.value.startsWith("data:") ? (openBlock(), createElementBlock("small", _hoisted_70, "已填图片链接，商品和表格里都会直接预览；想统一成 4:3，点「换一张」上传本地图。")) : (openBlock(), createElementBlock("small", _hoisted_71, toDisplayString(c.hint) + "。上传后自动压成 600×450、4:3，比例不对会默认居中裁剪。", 1))
                    ])) : (openBlock(), createElementBlock(Fragment, { key: 1 }, [
                      c.k === "cat" ? (openBlock(), createElementBlock("div", _hoisted_72, [
                        withDirectives(createBaseVNode("input", {
                          "onUpdate:modelValue": ($event) => draft.value[c.i] = $event,
                          list: "bulk-cat-options",
                          placeholder: c.ph,
                          autocomplete: "off"
                        }, null, 8, _hoisted_73), [
                          [vModelText, draft.value[c.i]]
                        ]),
                        createBaseVNode("button", {
                          class: "btn sm",
                          type: "button",
                          onClick: _cache[10] || (_cache[10] = ($event) => openCatPicker(draft.value))
                        }, "已有分类")
                      ])) : c.k === "unit" ? (openBlock(), createElementBlock("div", _hoisted_74, [
                        withDirectives(createBaseVNode("input", {
                          "onUpdate:modelValue": ($event) => draft.value[c.i] = $event,
                          list: "bulk-unit-options",
                          placeholder: c.ph,
                          autocomplete: "off"
                        }, null, 8, _hoisted_75), [
                          [vModelText, draft.value[c.i]]
                        ]),
                        createBaseVNode("button", {
                          class: "btn sm",
                          type: "button",
                          onClick: _cache[11] || (_cache[11] = ($event) => openUnitPicker(draft.value))
                        }, "常用单位")
                      ])) : c.k === "split" ? withDirectives((openBlock(), createElementBlock("select", {
                        key: 2,
                        "onUpdate:modelValue": ($event) => draft.value[c.i] = $event,
                        class: "edit-select"
                      }, [
                        _cache[53] || (_cache[53] = createBaseVNode("option", { value: "" }, "不是分装", -1)),
                        (openBlock(true), createElementBlock(Fragment, null, renderList(splitOptionsFor(draft.value), (n) => {
                          return openBlock(), createElementBlock("option", {
                            key: n,
                            value: n
                          }, toDisplayString(n), 9, _hoisted_77);
                        }), 128))
                      ], 8, _hoisted_76)), [
                        [vModelSelect, draft.value[c.i]]
                      ]) : c.k === "desc" ? withDirectives((openBlock(), createElementBlock("textarea", {
                        key: 3,
                        "onUpdate:modelValue": ($event) => draft.value[c.i] = $event,
                        rows: "3",
                        placeholder: c.ph
                      }, null, 8, _hoisted_78)), [
                        [vModelText, draft.value[c.i]]
                      ]) : withDirectives((openBlock(), createElementBlock("input", {
                        key: 4,
                        "onUpdate:modelValue": ($event) => draft.value[c.i] = $event,
                        placeholder: c.ph,
                        inputmode: c.type === "number" ? "decimal" : "text",
                        autocomplete: "off"
                      }, null, 8, _hoisted_79)), [
                        [vModelText, draft.value[c.i]]
                      ]),
                      c.hint ? (openBlock(), createElementBlock("small", _hoisted_80, toDisplayString(c.hint), 1)) : createCommentVNode("", true)
                    ], 64))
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
        batchOpen.value ? (openBlock(), createElementBlock("div", {
          key: 1,
          class: "mask",
          onClick: _cache[14] || (_cache[14] = withModifiers(($event) => batchOpen.value = false, ["self"]))
        }, [
          createBaseVNode("div", _hoisted_81, [
            createBaseVNode("header", _hoisted_82, [
              createBaseVNode("div", null, [
                createBaseVNode("b", null, "批量填入 " + toDisplayString(selectedCount.value) + " 行", 1),
                _cache[54] || (_cache[54] = createBaseVNode("span", null, "只改勾选的字段，没勾的保持原样", -1))
              ]),
              createBaseVNode("button", {
                class: "icon-btn",
                type: "button",
                "aria-label": "关闭",
                onClick: _cache[12] || (_cache[12] = ($event) => batchOpen.value = false)
              }, [
                createVNode(_sfc_main$1, {
                  name: "close",
                  size: 18
                })
              ])
            ]),
            createBaseVNode("div", _hoisted_83, [
              createBaseVNode("div", _hoisted_84, [
                (openBlock(), createElementBlock(Fragment, null, renderList(BATCH_FIELDS, (f) => {
                  return createBaseVNode("label", {
                    key: f.k,
                    class: normalizeClass(["batch-field", { on: batchFill.value[f.k].on }])
                  }, [
                    createBaseVNode("span", _hoisted_85, [
                      withDirectives(createBaseVNode("input", {
                        "onUpdate:modelValue": ($event) => batchFill.value[f.k].on = $event,
                        type: "checkbox"
                      }, null, 8, _hoisted_86), [
                        [vModelCheckbox, batchFill.value[f.k].on]
                      ])
                    ]),
                    createBaseVNode("span", _hoisted_87, toDisplayString(f.label), 1),
                    f.type !== "select" ? withDirectives((openBlock(), createElementBlock("input", {
                      key: 0,
                      "onUpdate:modelValue": ($event) => batchFill.value[f.k].value = $event,
                      type: f.type === "number" ? "number" : "text",
                      inputmode: f.type === "number" ? "decimal" : "text",
                      list: f.list || void 0,
                      disabled: !batchFill.value[f.k].on,
                      placeholder: batchFill.value[f.k].on ? "统一填成…" : "不修改",
                      autocomplete: "off"
                    }, null, 8, _hoisted_88)), [
                      [vModelDynamic, batchFill.value[f.k].value]
                    ]) : withDirectives((openBlock(), createElementBlock("select", {
                      key: 1,
                      "onUpdate:modelValue": ($event) => batchFill.value[f.k].value = $event,
                      disabled: !batchFill.value[f.k].on
                    }, [
                      _cache[55] || (_cache[55] = createBaseVNode("option", { value: "" }, "不是分装 / 清空", -1)),
                      (openBlock(true), createElementBlock(Fragment, null, renderList(splitOptionsFor(null), (n) => {
                        return openBlock(), createElementBlock("option", {
                          key: n,
                          value: n
                        }, toDisplayString(n), 9, _hoisted_90);
                      }), 128))
                    ], 8, _hoisted_89)), [
                      [vModelSelect, batchFill.value[f.k].value]
                    ])
                  ], 2);
                }), 64))
              ]),
              _cache[56] || (_cache[56] = createBaseVNode("p", {
                class: "hint",
                style: { "margin": "10px 2px 0", "line-height": "1.6" }
              }, "售价、成本、库存、分类、条码、追溯码、单位、步长、描述、分装关系都能统一填；图片链接和主图不在这里改。", -1))
            ]),
            createBaseVNode("footer", _hoisted_91, [
              createBaseVNode("button", {
                class: "btn",
                type: "button",
                onClick: _cache[13] || (_cache[13] = ($event) => batchOpen.value = false)
              }, "取消"),
              createBaseVNode("button", {
                class: "btn primary",
                type: "button",
                onClick: applyBatchFill
              }, "填入 " + toDisplayString(selectedCount.value) + " 行", 1)
            ])
          ])
        ])) : createCommentVNode("", true),
        batchChoiceOpen.value && batchQueue.value ? (openBlock(), createElementBlock("div", {
          key: 2,
          class: "mask",
          onClick: withModifiers(cancelBatchChoice, ["self"])
        }, [
          createBaseVNode("div", _hoisted_92, [
            createBaseVNode("div", _hoisted_93, [
              createVNode(_sfc_main$1, {
                name: "alert",
                size: 24
              })
            ]),
            createBaseVNode("b", null, "从第 " + toDisplayString(batchQueue.value.start + 1) + " 行开始，后面已经有主图", 1),
            createBaseVNode("p", null, "已有图的第 " + toDisplayString(batchQueue.value.conflicts.slice(0, 8).map((i) => i + 1).join("、")) + toDisplayString(batchQueue.value.conflicts.length > 8 ? " 等" : "") + " 行。要跳过它们、把图依次补到后面没图的行，还是从第 " + toDisplayString(batchQueue.value.start + 1) + " 行直接覆盖？", 1),
            createBaseVNode("div", _hoisted_94, [
              createBaseVNode("button", {
                class: "btn primary",
                type: "button",
                onClick: batchSkipExisting
              }, "跳过有图的，依次插入"),
              createBaseVNode("button", {
                class: "btn danger-ghost",
                type: "button",
                onClick: batchOverwriteExisting
              }, "从第 " + toDisplayString(batchQueue.value.start + 1) + " 行直接覆盖", 1),
              createBaseVNode("button", {
                class: "btn",
                type: "button",
                onClick: cancelBatchChoice
              }, "取消")
            ])
          ])
        ])) : createCommentVNode("", true),
        unitOpen.value ? (openBlock(), createElementBlock("div", {
          key: 3,
          class: "mask",
          onClick: _cache[18] || (_cache[18] = withModifiers(($event) => unitOpen.value = false, ["self"]))
        }, [
          createBaseVNode("div", _hoisted_95, [
            createBaseVNode("header", _hoisted_96, [
              _cache[57] || (_cache[57] = createBaseVNode("div", null, [
                createBaseVNode("b", null, "选一个常用单位"),
                createBaseVNode("span", null, "也可以关掉这页，直接在里面手输")
              ], -1)),
              createBaseVNode("button", {
                class: "icon-btn",
                type: "button",
                "aria-label": "关闭",
                onClick: _cache[15] || (_cache[15] = ($event) => unitOpen.value = false)
              }, [
                createVNode(_sfc_main$1, {
                  name: "close",
                  size: 18
                })
              ])
            ]),
            createBaseVNode("div", _hoisted_97, [
              unitOptions.value.length ? (openBlock(), createElementBlock("div", _hoisted_98, [
                (openBlock(true), createElementBlock(Fragment, null, renderList(unitOptions.value, (u) => {
                  return openBlock(), createElementBlock("button", {
                    key: u,
                    class: "cat-option",
                    type: "button",
                    onClick: ($event) => chooseUnit(u)
                  }, [
                    createBaseVNode("span", null, toDisplayString(u), 1),
                    createVNode(_sfc_main$1, {
                      name: "check",
                      size: 15
                    })
                  ], 8, _hoisted_99);
                }), 128))
              ])) : (openBlock(), createElementBlock("div", _hoisted_100, [..._cache[58] || (_cache[58] = [
                createBaseVNode("b", null, "还没有常用单位", -1),
                createBaseVNode("span", null, "直接输「件」「卷」「kg」都可以；常用单位会从商品库和当前表格里自动收集。", -1)
              ])]))
            ]),
            createBaseVNode("footer", _hoisted_101, [
              createBaseVNode("button", {
                class: "btn",
                type: "button",
                onClick: _cache[16] || (_cache[16] = ($event) => unitOpen.value = false)
              }, "自己输入"),
              unitTarget.value && unitTarget.value[8] ? (openBlock(), createElementBlock("button", {
                key: 0,
                class: "btn danger-ghost",
                type: "button",
                onClick: _cache[17] || (_cache[17] = ($event) => chooseUnit(""))
              }, "清空单位")) : createCommentVNode("", true)
            ])
          ])
        ])) : createCommentVNode("", true),
        catOpen.value ? (openBlock(), createElementBlock("div", {
          key: 4,
          class: "mask",
          onClick: _cache[22] || (_cache[22] = withModifiers(($event) => catOpen.value = false, ["self"]))
        }, [
          createBaseVNode("div", _hoisted_102, [
            createBaseVNode("header", _hoisted_103, [
              _cache[59] || (_cache[59] = createBaseVNode("div", null, [
                createBaseVNode("b", null, "选一个已有分类"),
                createBaseVNode("span", null, "也可以关掉这页，直接在格子里手输")
              ], -1)),
              createBaseVNode("button", {
                class: "icon-btn",
                type: "button",
                "aria-label": "关闭",
                onClick: _cache[19] || (_cache[19] = ($event) => catOpen.value = false)
              }, [
                createVNode(_sfc_main$1, {
                  name: "close",
                  size: 18
                })
              ])
            ]),
            createBaseVNode("div", _hoisted_104, [
              categoryOptions.value.length ? (openBlock(), createElementBlock("div", _hoisted_105, [
                (openBlock(true), createElementBlock(Fragment, null, renderList(categoryOptions.value, (name) => {
                  return openBlock(), createElementBlock("button", {
                    key: name,
                    class: "cat-option",
                    type: "button",
                    onClick: ($event) => chooseCat(name)
                  }, [
                    createBaseVNode("span", null, toDisplayString(name), 1),
                    createVNode(_sfc_main$1, {
                      name: "check",
                      size: 15
                    })
                  ], 8, _hoisted_106);
                }), 128))
              ])) : (openBlock(), createElementBlock("div", _hoisted_107, [..._cache[60] || (_cache[60] = [
                createBaseVNode("b", null, "商品库还没有分类", -1),
                createBaseVNode("span", null, "直接在这行输入「胶带」或「胶带 / 分装」，送回账本导入时会一起建好。", -1)
              ])]))
            ]),
            createBaseVNode("footer", _hoisted_108, [
              createBaseVNode("button", {
                class: "btn",
                type: "button",
                onClick: _cache[20] || (_cache[20] = ($event) => catOpen.value = false)
              }, "自己输入"),
              catTarget.value && catTarget.value[5] ? (openBlock(), createElementBlock("button", {
                key: 0,
                class: "btn danger-ghost",
                type: "button",
                onClick: _cache[21] || (_cache[21] = ($event) => chooseCat(""))
              }, "清空分类")) : createCommentVNode("", true)
            ])
          ])
        ])) : createCommentVNode("", true),
        pasteOpen.value ? (openBlock(), createElementBlock("div", {
          key: 5,
          class: "mask",
          onClick: _cache[26] || (_cache[26] = withModifiers(($event) => pasteOpen.value = false, ["self"]))
        }, [
          createBaseVNode("div", _hoisted_109, [
            createBaseVNode("header", _hoisted_110, [
              _cache[61] || (_cache[61] = createBaseVNode("div", null, [
                createBaseVNode("b", null, "从 Excel 粘贴"),
                createBaseVNode("span", null, "整块选中复制，直接粘；第一行有表头也能认")
              ], -1)),
              createBaseVNode("button", {
                class: "icon-btn",
                type: "button",
                "aria-label": "关闭",
                onClick: _cache[23] || (_cache[23] = ($event) => pasteOpen.value = false)
              }, [
                createVNode(_sfc_main$1, {
                  name: "close",
                  size: 18
                })
              ])
            ]),
            createBaseVNode("div", _hoisted_111, [
              withDirectives(createBaseVNode("textarea", {
                "onUpdate:modelValue": _cache[24] || (_cache[24] = ($event) => pasteText.value = $event),
                class: "paste-box",
                rows: "9",
                placeholder: "商品名称	售价	商品成本	其他成本	库存	分类	条形码…\n街景胶带整卷	16.80	8.00	0.40	3	胶带	690000000001…"
              }, null, 512), [
                [vModelText, pasteText.value]
              ]),
              createBaseVNode("div", { class: "paste-tip" }, [
                _cache[62] || (_cache[62] = createBaseVNode("span", null, "没有表头时，按 15 列顺序读；只有名称和售价两列也能先粘进来。", -1)),
                createBaseVNode("button", {
                  class: "btn sm",
                  type: "button",
                  onClick: pasteFromClipboard
                }, "读剪贴板")
              ])
            ]),
            createBaseVNode("footer", _hoisted_112, [
              createBaseVNode("button", {
                class: "btn",
                type: "button",
                onClick: _cache[25] || (_cache[25] = ($event) => pasteOpen.value = false)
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
          key: 6,
          class: "mask",
          onClick: _cache[28] || (_cache[28] = withModifiers(($event) => handoffOpen.value = false, ["self"]))
        }, [
          createBaseVNode("div", _hoisted_113, [
            createBaseVNode("div", _hoisted_114, [
              createVNode(_sfc_main$1, {
                name: "check",
                size: 26
              })
            ]),
            _cache[63] || (_cache[63] = createBaseVNode("b", null, "已送回账本", -1)),
            createBaseVNode("p", null, toDisplayString(stats.value.rows) + " 行商品已经交给「导入商品」，账本那边会自动打开预览。", 1),
            _cache[64] || (_cache[64] = createBaseVNode("div", { class: "modal-steps" }, [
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
            createBaseVNode("div", _hoisted_115, [
              createBaseVNode("button", {
                class: "btn primary",
                type: "button",
                onClick: goBack
              }, "没跳过去？返回上一页"),
              createBaseVNode("button", {
                class: "btn",
                type: "button",
                onClick: _cache[27] || (_cache[27] = ($event) => handoffOpen.value = false)
              }, "留在这页")
            ])
          ])
        ])) : createCommentVNode("", true),
        createBaseVNode("input", {
          ref_key: "fileEl",
          ref: fileEl,
          class: "file-el",
          type: "file",
          accept: "image/*",
          onChange: onImageFile
        }, null, 544),
        createBaseVNode("input", {
          ref_key: "batchFileEl",
          ref: batchFileEl,
          class: "file-el",
          type: "file",
          accept: "image/*",
          multiple: "",
          onChange: onBatchFiles
        }, null, 544),
        createVNode(ImageCropSheet, {
          show: cropOpen.value,
          "onUpdate:show": _cache[29] || (_cache[29] = ($event) => cropOpen.value = $event),
          src: cropSrc.value,
          aspect: IMG_ASPECT,
          onConfirm: onCropConfirm
        }, null, 8, ["show", "src"]),
        toast.value ? (openBlock(), createElementBlock("div", _hoisted_116, toDisplayString(toast.value), 1)) : createCommentVNode("", true)
      ]);
    };
  }
};
const ImportToolApp = /* @__PURE__ */ _export_sfc(_sfc_main, [["__scopeId", "data-v-a7e421b0"]]);
const app = createApp(ImportToolApp);
app.component("VarPopup", stdin_default);
app.mount("#bulk");
