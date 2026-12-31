window.__ModuleLoader__.load({
  id: '@local/dsh-usage-cost',
  factory(require) {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const h = React.createElement
    const { useCallback, useEffect, useId, useRef, useState } = React

    const NS = 'usageCost'
    const ROUTE = '/api/usage-cost/stats'
    const SAVE_ROUTE = '/api/usage-cost/prices'
    const POLL_MS = 8000

    const DICTS = {
      zh: {
        cost: '费用',
        turn: '本轮',
        day: '日',
        week: '周',
        month: '月',
        peak: '峰时',
        offPeak: '谷时',
        flat: '统一',
        currentPeriod: '当前时段',
        today: '今日',
        thisWeek: '本周',
        thisMonth: '本月',
        unpricedShort: '未配置',
        title: '费用与 Token 用量',
        close: '关闭',
        loading: '正在统计…',
        error: '费用统计暂不可用',
        retry: '重试',
        refresh: '刷新',
        refreshing: '统计中…',
        stale: '更新失败',
        periodTabs: '统计时段',
        model: '模型',
        cacheHit: '缓存命中',
        cacheMiss: '未命中缓存',
        cacheWrite: '缓存写入',
        output: '输出',
        total: '合计',
        noData: '该时段暂无用量记录',
        pricingNotice: '当前统计范围内有用量的时段尚未配置单价，费用暂不可用。',
        partialNotice: '部分模型或时段尚未配置单价，带 * 的费用仅包含已配置单价的时段。',
        pricingHint: '费用按每百万 Token 的峰谷/统一单价估算，可在「设置单价」或插件配置中修改。',
        timezone: '时区：{zone}',
        updated: '更新于 {time}',
        running: '进行中',
        completed: '已完成',
        unreadable: '{count} 个会话无法读取，未计入统计。',
        turnUnavailable: '本轮暂无用量记录',
        openDetails: '查看费用与 Token 明细',
        turnNumber: '第 {turn} 轮',
        noPriceModels: '未配置单价：{models}',
        details: '明细',
        editPrice: '设置单价',
        priceEditorTitle: '设置当前模型单价',
        priceEditorModel: '当前模型',
        priceEditorUnit: '单位：{currency} / 百万 Token',
        priceEditorFlatNote: '当前模型使用统一单价，保存后将改为峰时/谷时单价。',
        priceEditorPrivacy: '只保存模型路由和单价，不读取或保存 API Key。',
        sameAsMiss: '同未命中价',
        save: '保存',
        saving: '保存中…',
        cancel: '取消',
        invalidPrice: '请输入不小于 0 的有效数字',
        invalidPriceFields: '请填写有效的必填项：{fields}',
        priceEditorRequired: '带 * 为必填；缓存命中/写入留空时沿用未命中价。',
        requiredPrice: '必填',
        saveSuccess: '单价已保存',
        saveFailed: '保存失败，请稍后重试',
        configNotSupported: '当前 profile 不支持保存配置',
      },
      en: {
        cost: 'Cost',
        turn: 'This turn',
        day: 'Day',
        week: 'Week',
        month: 'Month',
        peak: 'Peak',
        offPeak: 'Off-peak',
        flat: 'Flat',
        currentPeriod: 'Current period',
        today: 'Today',
        thisWeek: 'This week',
        thisMonth: 'This month',
        unpricedShort: 'Unpriced',
        title: 'Cost and token usage',
        close: 'Close',
        loading: 'Calculating…',
        error: 'Cost statistics are unavailable',
        retry: 'Retry',
        refresh: 'Refresh',
        refreshing: 'Updating…',
        stale: 'Update failed',
        periodTabs: 'Statistics period',
        model: 'Model',
        cacheHit: 'Cache hit',
        cacheMiss: 'Cache miss',
        cacheWrite: 'Cache write',
        output: 'Output',
        total: 'Total',
        noData: 'No usage recorded for this period',
        pricingNotice: 'No price is configured for the rate periods used in this range, so cost is unavailable.',
        partialNotice: 'Some models or rate periods have no configured price. Costs marked * include only priced periods.',
        pricingHint: 'Costs are estimated from per-million-token peak/off-peak or flat prices. Use Set prices or the plugin configuration to change them.',
        timezone: 'Timezone: {zone}',
        updated: 'Updated {time}',
        running: 'In progress',
        completed: 'Completed',
        unreadable: '{count} sessions could not be read and are not included.',
        turnUnavailable: 'No usage recorded for this turn',
        openDetails: 'View cost and token details',
        turnNumber: 'Turn {turn}',
        noPriceModels: 'No price configured: {models}',
        details: 'Details',
        editPrice: 'Set prices',
        priceEditorTitle: 'Set current model prices',
        priceEditorModel: 'Current model',
        priceEditorUnit: 'Unit: {currency} per 1M tokens',
        priceEditorFlatNote: 'This model currently has one flat price; saving switches it to peak/off-peak pricing.',
        priceEditorPrivacy: 'Only the model route and prices are saved; no API key is read or stored.',
        sameAsMiss: 'Same as cache miss',
        save: 'Save',
        saving: 'Saving…',
        cancel: 'Cancel',
        invalidPrice: 'Enter a valid number greater than or equal to 0',
        invalidPriceFields: 'Enter valid values for: {fields}',
        priceEditorRequired: 'Fields marked * are required; leave cache hit/write blank to use the cache-miss price.',
        requiredPrice: 'Required',
        saveSuccess: 'Prices saved',
        saveFailed: 'Save failed. Try again.',
        configNotSupported: 'This profile cannot save configuration',
      },
    }

    function emptyRateForm() {
      return { input: '', cacheRead: '', cacheWrite: '', output: '' }
    }

    function rateFormFromPrice(rate) {
      if (rate === null || rate === undefined) return emptyRateForm()
      return {
        input: String(rate.input ?? ''),
        cacheRead: String(rate.cacheRead ?? ''),
        cacheWrite: String(rate.cacheWrite ?? ''),
        output: String(rate.output ?? ''),
      }
    }

    function initialPriceForm(pricing) {
      if (pricing === null || pricing === undefined) {
        return { peak: emptyRateForm(), offPeak: emptyRateForm() }
      }
      if (pricing.timeBased) {
        return {
          peak: rateFormFromPrice(pricing.peak),
          offPeak: rateFormFromPrice(pricing.offPeak),
        }
      }
      return {
        peak: rateFormFromPrice(pricing.flat),
        offPeak: rateFormFromPrice(pricing.flat),
      }
    }

    function parsePriceNumber(value) {
      if (typeof value !== 'string' || value.trim() === '') return null
      const number = Number(value)
      return Number.isFinite(number) && number >= 0 ? number : null
    }

    function readRateForm(form) {
      const input = parsePriceNumber(form.input)
      const output = parsePriceNumber(form.output)
      if (input === null || output === null) return null
      const cacheRead = form.cacheRead.trim() === '' ? undefined : parsePriceNumber(form.cacheRead)
      const cacheWrite = form.cacheWrite.trim() === '' ? undefined : parsePriceNumber(form.cacheWrite)
      if (cacheRead === null || cacheWrite === null) return null
      return {
        input,
        output,
        ...(cacheRead === undefined ? {} : { cacheRead }),
        ...(cacheWrite === undefined ? {} : { cacheWrite }),
      }
    }

    function completeRate(rate) {
      return {
        input: rate.input,
        cacheRead: rate.cacheRead ?? rate.input,
        cacheWrite: rate.cacheWrite ?? rate.input,
        output: rate.output,
      }
    }

    function ratesEqual(left, right) {
      return left !== null
        && right !== null
        && typeof left === 'object'
        && typeof right === 'object'
        && left.input === right.input
        && left.cacheRead === right.cacheRead
        && left.cacheWrite === right.cacheWrite
        && left.output === right.output
    }

    const PRICE_FIELD_LABELS = {
      input: 'cacheMiss',
      cacheRead: 'cacheHit',
      cacheWrite: 'cacheWrite',
      output: 'output',
    }

    function collectInvalidPriceFields(form) {
      const invalid = []
      for (const period of ['peak', 'offPeak']) {
        for (const [field, required] of [['input', true], ['cacheRead', false], ['cacheWrite', false], ['output', true]]) {
          const raw = form[period][field]
          if (typeof raw !== 'string' || raw.trim() === '') {
            if (required) invalid.push({ period, field, labelKey: PRICE_FIELD_LABELS[field], required: true })
            continue
          }
          const number = Number(raw)
          if (!Number.isFinite(number) || number < 0) {
            invalid.push({ period, field, labelKey: PRICE_FIELD_LABELS[field], required })
          }
        }
      }
      return invalid
    }

    const CSS = `
.dsh-usage-cost-root {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px);
  line-height: calc(20px + var(--dsh-content-font-delta-secondary, 0px));
}
.dsh-usage-cost-bar {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 2px 10px;
  box-sizing: border-box;
  max-width: 100%;
  min-width: 0;
  padding: 1px 8px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  font: inherit;
  line-height: inherit;
  cursor: pointer;
}
.dsh-usage-cost-bar:hover,
.dsh-usage-cost-bar[aria-expanded='true'] {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-secondary);
}
.dsh-usage-cost-prefix {
  color: var(--dsw-alias-label-tertiary);
  font-weight: 500;
  white-space: nowrap;
}
.dsh-usage-cost-seg {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  min-width: 0;
  white-space: nowrap;
}
.dsh-usage-cost-label { color: var(--dsw-alias-label-tertiary); }
.dsh-usage-cost-value {
  color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums;
}
.dsh-usage-cost-seg.is-turn .dsh-usage-cost-value {
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-usage-cost-caret {
  width: 12px;
  height: 12px;
  flex: none;
  color: var(--dsw-alias-label-tertiary);
  transition: transform 0.15s ease;
}
.dsh-usage-cost-bar[aria-expanded='true'] .dsh-usage-cost-caret { transform: rotate(180deg); }
.dsh-usage-cost-stale {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  white-space: nowrap;
}
.dsh-usage-cost-dot {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: var(--dsw-alias-state-error-primary);
}
.dsh-usage-cost-panel {
  position: fixed;
  z-index: 1100;
  box-sizing: border-box;
  left: 12px;
  right: 12px;
  margin: 0 auto;
  width: auto;
  max-width: 720px;
  max-height: calc(100dvh - 12px - max(12px, var(--dsh-frame-overlay-top, 12px)));
  overflow-x: hidden;
  overflow-y: auto;
  padding: 16px;
  border: 0;
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-specific-menu);
  backdrop-filter: var(--dsw-menu-backdrop-filter);
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary);
  box-shadow: var(--dsw-elevation-prominent);
  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);
  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);
  font-size: 12px;
  line-height: 18px;
  cursor: default;
  top: max(12px, var(--dsh-frame-overlay-top, 12px));
  bottom: calc(anchor(top) + 8px);
  height: fit-content;
  align-self: end;
  position-area: none;
  position-try-fallbacks: --dsh-usage-cost-below;
}
.dsh-usage-cost-panel:focus { outline: none; }
@position-try --dsh-usage-cost-below {
  top: calc(anchor(bottom) + 8px);
  bottom: 12px;
  align-self: start;
}
.dsh-usage-cost-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 8px;
}
.dsh-usage-cost-title {
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  font-weight: 500;
}
.dsh-usage-cost-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  min-width: 0;
}
.dsh-usage-cost-now {
  padding: 1px 7px;
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 18px;
  white-space: nowrap;
}
.dsh-usage-cost-actions {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
}
.dsh-usage-cost-textbtn,
.dsh-usage-cost-iconbtn {
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  cursor: pointer;
}
.dsh-usage-cost-textbtn { padding: 2px 6px; }
.dsh-usage-cost-iconbtn {
  width: 24px;
  height: 24px;
  padding: 0;
  font-size: 18px;
  line-height: 1;
}
.dsh-usage-cost-textbtn:hover,
.dsh-usage-cost-iconbtn:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-usage-cost-textbtn:disabled { opacity: 0.5; cursor: default; }
.dsh-usage-cost-notice {
  margin: 8px 0 0;
  padding: 8px 10px;
  border-left: 2px solid var(--dsw-alias-state-warn-primary);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 17px;
}
.dsh-usage-cost-notice.is-error { border-left-color: var(--dsw-alias-state-error-primary); }
.dsh-usage-cost-notice.is-success { border-left-color: var(--dsw-alias-state-success-primary); }
.dsh-usage-cost-notice-line { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.dsh-usage-cost-turn-summary {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 10px;
  padding: 8px 10px;
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
}
.dsh-usage-cost-turn-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
}
.dsh-usage-cost-turn-name {
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-usage-cost-turn-meta { color: var(--dsw-alias-label-tertiary); font-size: 11px; }
.dsh-usage-cost-turn-cost {
  margin-left: auto;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.dsh-usage-cost-turn-tokens {
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.dsh-usage-cost-tabs {
  display: inline-flex;
  gap: 2px;
  margin-top: 12px;
  padding: 2px;
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
}
.dsh-usage-cost-tab {
  padding: 3px 10px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  line-height: 18px;
  cursor: pointer;
}
.dsh-usage-cost-tab:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-usage-cost-tab.is-active {
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  box-shadow: inset 0 0 0 0.5px var(--dsw-alias-border-l2);
}
.dsh-usage-cost-period-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-usage-cost-period-name { color: var(--dsw-alias-label-primary); font-weight: 500; }
.dsh-usage-cost-period-range {
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.dsh-usage-cost-table-wrap {
  margin-top: 8px;
  overflow-x: auto;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-sm);
}
.dsh-usage-cost-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}
.dsh-usage-cost-table th {
  padding: 6px 8px;
  border: none;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-tertiary);
  font-weight: 500;
  text-align: right;
  white-space: nowrap;
}
.dsh-usage-cost-table td {
  padding: 6px 8px;
  border-top: 0.5px solid var(--dsw-alias-border-l1);
  text-align: right;
  vertical-align: top;
  white-space: nowrap;
}
.dsh-usage-cost-table th.is-left,
.dsh-usage-cost-table td.is-left { text-align: left; }
.dsh-usage-cost-table td.is-left {
  min-width: 140px;
  max-width: 260px;
  white-space: normal;
}
.dsh-usage-cost-table tfoot td {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-usage-cost-model { color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.dsh-usage-cost-provider {
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  overflow-wrap: anywhere;
}
.dsh-usage-cost-period-tag {
  display: inline-block;
  margin-top: 2px;
  padding: 0 5px;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  color: var(--dsw-alias-label-secondary);
  font-size: 10px;
  line-height: 16px;
  white-space: nowrap;
}
.dsh-usage-cost-table td.is-cost { color: var(--dsw-alias-label-primary); }
.dsh-usage-cost-table td.is-missing { color: var(--dsw-alias-label-secondary); }
.dsh-usage-cost-empty {
  padding: 16px 8px;
  color: var(--dsw-alias-label-tertiary);
  text-align: center;
}
.dsh-usage-cost-foot {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 10px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
}
.dsh-usage-cost-foot-line { display: flex; flex-wrap: wrap; gap: 4px 10px; }
.dsh-usage-cost-foot-warn {
  padding-left: 6px;
  border-left: 2px solid var(--dsw-alias-state-warn-primary);
  color: var(--dsw-alias-label-secondary);
}
.dsh-usage-cost-editor {
  margin-top: 10px;
  padding: 10px;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
}
.dsh-usage-cost-editor-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 12px;
}
.dsh-usage-cost-editor-title {
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-usage-cost-editor-model {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  overflow-wrap: anywhere;
}
.dsh-usage-cost-editor-hint {
  margin-top: 2px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
}
.dsh-usage-cost-editor-note {
  margin-top: 6px;
  padding-left: 6px;
  border-left: 2px solid var(--dsw-alias-state-warn-primary);
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}
.dsh-usage-cost-editor-table {
  width: 100%;
  margin-top: 8px;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 12px;
  line-height: 18px;
}
.dsh-usage-cost-editor-table th {
  padding: 2px 4px 4px;
  color: var(--dsw-alias-label-tertiary);
  font-weight: 500;
  text-align: right;
  white-space: nowrap;
}
.dsh-usage-cost-editor-table th.is-left { text-align: left; }
.dsh-usage-cost-editor-table tbody th.is-left {
  padding: 2px 4px;
  color: var(--dsw-alias-label-secondary);
  font-weight: 400;
  white-space: normal;
}
.dsh-usage-cost-editor-table td { padding: 2px 4px; }
.dsh-usage-cost-editor-table td.is-left { color: var(--dsw-alias-label-secondary); }
.dsh-usage-cost-editor-table th:first-child,
.dsh-usage-cost-editor-table td:first-child { width: 34%; }
.dsh-usage-cost-editor-input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  padding: 3px 6px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.dsh-usage-cost-editor-input:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-usage-cost-editor-privacy {
  margin-top: 6px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
}
.dsh-usage-cost-editor-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}
.dsh-usage-cost-savebtn {
  padding: 4px 12px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-weight: 500;
  cursor: pointer;
}
.dsh-usage-cost-savebtn:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-usage-cost-savebtn:disabled { opacity: 0.5; cursor: default; }
.dsh-usage-cost-loading { padding: 14px 0; color: var(--dsw-alias-label-tertiary); text-align: center; }
`

    function fallbackTranslate(key, params) {
      let text = DICTS.en[key] ?? key
      if (params !== undefined) {
        for (const [name, value] of Object.entries(params)) {
          text = text.replaceAll(`{${name}}`, String(value))
        }
      }
      return text
    }

    function formatCost(value, currency) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      const absolute = Math.abs(value)
      if (absolute === 0) return `${currency}0.00`
      const digits = absolute < 0.0001 ? 6 : 4
      return `${currency}${new Intl.NumberFormat(undefined, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(value)}`
    }

    function formatInteger(value) {
      return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(
        typeof value === 'number' && Number.isFinite(value) ? value : 0,
      )
    }

    function formatDate(ms) {
      const date = new Date(ms)
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    }

    function formatRange(period) {
      if (period === undefined || period === null) return ''
      if (typeof period.startDate === 'string' && typeof period.endDate === 'string') {
        return period.startDate === period.endDate ? period.startDate : `${period.startDate} – ${period.endDate}`
      }
      const start = formatDate(period.start)
      const end = formatDate(period.end - 1)
      return start === end ? start : `${start} – ${end}`
    }

    function hasAnyConfiguredCost(summary) {
      if (summary === undefined || summary === null || !Array.isArray(summary.models)) return false
      return summary.models.some(model => (
        Array.isArray(model.segments) && model.segments.length > 0
          ? model.segments.some(segment => segment.configured)
          : model.configured
      ))
    }

    function costText(summary, currency, tr) {
      if (summary === undefined || summary === null) return '—'
      const models = Array.isArray(summary.models) ? summary.models : []
      if (models.length === 0) return formatCost(0, currency)
      if (Array.isArray(summary.missingModels) && summary.missingModels.length > 0) {
        return hasAnyConfiguredCost(summary)
          ? `${formatCost(summary.cost, currency)}*`
          : tr('unpricedShort')
      }
      return formatCost(summary.cost, currency)
    }

    function totalCostText(summary, currency, tr) {
      if (summary === undefined || summary === null) return '—'
      if (summary.configured) return formatCost(summary.cost, currency)
      return hasAnyConfiguredCost(summary)
        ? `${formatCost(summary.cost, currency)}*`
        : tr('unpricedShort')
    }

    function useDismiss(open, setOpen, rootRef, panelRef) {
      useEffect(() => {
        if (!open) return undefined
        const onKeyDown = (event) => {
          if (event.key === 'Escape') setOpen(false)
        }
        const onPointerDown = (event) => {
          const target = event.target
          if (!(target instanceof Node)) return
          if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return
          setOpen(false)
        }
        const onClick = (event) => {
          const target = event.target
          if (!(target instanceof Node)) return
          if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return
          setOpen(false)
        }
        document.addEventListener('keydown', onKeyDown)
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('click', onClick, true)
        return () => {
          document.removeEventListener('keydown', onKeyDown)
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('click', onClick, true)
        }
      }, [open, setOpen, rootRef, panelRef])
    }

    function UsageCostDock({ sessionId, useSession, t }) {
      const tr = typeof t === 'function' ? t : fallbackTranslate
      const running = useSession(snapshot => snapshot.running)
      const [data, setData] = useState(null)
      const [error, setError] = useState(null)
      const [loading, setLoading] = useState(true)
      const [refreshing, setRefreshing] = useState(false)
      const [editorOpen, setEditorOpen] = useState(false)
      const [priceForm, setPriceForm] = useState(() => initialPriceForm(null))
      const [saving, setSaving] = useState(false)
      const [saveMessage, setSaveMessage] = useState(null)
      const [invalidPriceFields, setInvalidPriceFields] = useState([])
      const [open, setOpen] = useState(false)
      const [tab, setTab] = useState('day')
      const requestRef = useRef(0)
      const rootRef = useRef(null)
      const panelRef = useRef(null)
      const triggerRef = useRef(null)
      const editPriceBtnRef = useRef(null)
      const priceInputRefs = useRef({})
      const editorModelKey = useRef(null)
      const wasOpen = useRef(false)
      const previousRunning = useRef(running)
      const instanceId = useId().replace(/[^\w-]/g, '')
      const anchorName = `--dsh-usage-cost-${instanceId}`
      const panelId = `dsh-usage-cost-panel-${instanceId}`

      const load = useCallback(async (force = false) => {
        const request = ++requestRef.current
        try {
          const url = `${ROUTE}?sessionId=${encodeURIComponent(sessionId)}${force ? '&refresh=1' : ''}`
          const response = await fetch(url, {
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { Accept: 'application/json' },
          })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const payload = await response.json()
          if (request !== requestRef.current) return null
          setData(payload)
          setError(null)
          return payload
        } catch (cause) {
          if (request !== requestRef.current) return null
          setError(cause instanceof Error ? cause.message : String(cause))
          return null
        } finally {
          if (request === requestRef.current) setLoading(false)
        }
      }, [sessionId])

      useEffect(() => {
        setLoading(true)
        setData(null)
        load(false)
        const timer = setInterval(() => {
          if (document.visibilityState === 'visible') load(false)
        }, POLL_MS)
        const onFocus = () => {
          if (document.visibilityState === 'visible') load(false)
        }
        const onVisibility = () => {
          if (document.visibilityState === 'visible') load(false)
        }
        window.addEventListener('focus', onFocus)
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
          clearInterval(timer)
          window.removeEventListener('focus', onFocus)
          document.removeEventListener('visibilitychange', onVisibility)
          requestRef.current++
        }
      }, [load])

      useEffect(() => {
        const wasRunning = previousRunning.current
        previousRunning.current = running
        if (wasRunning && !running) load(true)
      }, [running, load])

      useEffect(() => {
        if (open) load(false)
      }, [open, load])

      useDismiss(open, setOpen, rootRef, panelRef)

      useEffect(() => {
        if (open) {
          wasOpen.current = true
          panelRef.current?.focus({ preventScroll: true })
          return undefined
        }
        if (!wasOpen.current) return undefined
        wasOpen.current = false
        const frame = requestAnimationFrame(() => {
          const active = document.activeElement
          if (active === null || active === document.body) {
            triggerRef.current?.focus({ preventScroll: true })
          }
        })
        return () => cancelAnimationFrame(frame)
      }, [open])

      useEffect(() => {
        if (!editorOpen) return undefined
        const frame = requestAnimationFrame(() => priceInputRefs.current['peak:input']?.focus({ preventScroll: true }))
        return () => cancelAnimationFrame(frame)
      }, [editorOpen])

      useEffect(() => {
        if (saveMessage?.kind !== 'success') return undefined
        const timer = setTimeout(() => setSaveMessage(null), 5000)
        return () => clearTimeout(timer)
      }, [saveMessage])

      useEffect(() => {
        if (!open) {
          setEditorOpen(false)
          setSaveMessage(null)
          setInvalidPriceFields([])
        }
      }, [open])

      const currency = typeof data?.currency === 'string' && data.currency !== '' ? data.currency : '¥'
      const currentTurn = data?.currentTurn ?? null
      const currentModel = data?.currentModel ?? null
      const currentPricing = data?.currentPricing ?? null
      useEffect(() => {
        if (editorOpen && editorModelKey.current !== null && editorModelKey.current !== (currentModel?.key ?? null)) {
          setEditorOpen(false)
          setSaveMessage(null)
          setInvalidPriceFields([])
          requestAnimationFrame(() => editPriceBtnRef.current?.focus({ preventScroll: true }))
        }
      }, [editorOpen, currentModel?.key])
      const periods = data?.periods ?? {}
      const selected = periods[tab]
      const hasData = data !== null
      const loadingText = loading ? '…' : '—'
      const segments = [
        { key: 'turn', label: tr('turn'), value: hasData ? costText(currentTurn, currency, tr) : loadingText, emphasize: true },
        { key: 'day', label: tr('day'), value: hasData ? costText(periods.day, currency, tr) : loadingText },
        { key: 'week', label: tr('week'), value: hasData ? costText(periods.week, currency, tr) : loadingText },
        { key: 'month', label: tr('month'), value: hasData ? costText(periods.month, currency, tr) : loadingText },
      ]
      const barText = `${tr('cost')} ${segments.map(segment => `${segment.label} ${segment.value}`).join(' · ')}${error !== null ? ` · ${tr('stale')}` : ''}`
      const tabs = [
        ['day', tr('today')],
        ['week', tr('thisWeek')],
        ['month', tr('thisMonth')],
      ]
      const priceRows = [
        ['input', 'cacheMiss', tr('requiredPrice'), true],
        ['cacheRead', 'cacheHit', tr('sameAsMiss'), false],
        ['cacheWrite', 'cacheWrite', tr('sameAsMiss'), false],
        ['output', 'output', tr('requiredPrice'), true],
      ]
      const selectedMissing = Array.isArray(selected?.missingModels) ? selected.missingModels : []
      const selectedMissingPrices = Array.isArray(selected?.missingPrices) ? selected.missingPrices : []
      const turnMissingPrices = Array.isArray(currentTurn?.missingPrices) ? currentTurn.missingPrices : []
      const missingPriceMap = new Map()
      for (const item of [...selectedMissingPrices, ...turnMissingPrices]) {
        if (item !== null && typeof item === 'object' && typeof item.key === 'string') {
          missingPriceMap.set(`${item.key}|${item.period}`, item)
        }
      }
      const missingPrices = [...missingPriceMap.values()]
      const selectedModels = Array.isArray(selected?.models) ? selected.models : []
      const selectedAllUnpriced = selectedModels.length > 0 && !hasAnyConfiguredCost(selected)
      const showCurrentPeriod = (data?.currentPeriod === 'peak' || data?.currentPeriod === 'offPeak')
        && (selected?.timeBased === true || currentTurn?.timeBased === true)
      const updatedTime = hasData
        ? new Date(data.generatedAt).toLocaleTimeString(undefined, (
            typeof data.timezone === 'string' && data.timezone !== '' ? { timeZone: data.timezone } : undefined
          ))
        : ''

      const onRefresh = async () => {
        if (refreshing) return
        setRefreshing(true)
        try {
          await load(true)
        } finally {
          setRefreshing(false)
        }
      }

      const onToggleEditor = () => {
        if (saving) return
        if (editorOpen) {
          setEditorOpen(false)
          setSaveMessage(null)
          setInvalidPriceFields([])
          editorModelKey.current = null
          requestAnimationFrame(() => editPriceBtnRef.current?.focus({ preventScroll: true }))
          return
        }
        if (currentModel === null) return
        editorModelKey.current = currentModel.key
        setPriceForm(initialPriceForm(currentPricing))
        setInvalidPriceFields([])
        setSaveMessage(null)
        setEditorOpen(true)
      }

      const updatePriceField = (period, field, value) => {
        setPriceForm(previous => ({
          ...previous,
          [period]: { ...previous[period], [field]: value },
        }))
        setInvalidPriceFields(previous => previous.filter(item => item !== `${period}:${field}`))
        if (saveMessage?.kind === 'error') setSaveMessage(null)
      }

      const onSavePrice = async () => {
        if (saving || currentModel === null || editorModelKey.current === null || editorModelKey.current !== currentModel.key) return
        const invalid = collectInvalidPriceFields(priceForm)
        if (invalid.length > 0) {
          const keys = invalid.map(item => `${item.period}:${item.field}`)
          setInvalidPriceFields(keys)
          setSaveMessage({
            kind: 'error',
            text: tr('invalidPriceFields', {
              fields: invalid.map(item => `${tr(item.period)} ${tr(item.labelKey)}`).join(', '),
            }),
          })
          priceInputRefs.current[keys[0]]?.focus()
          return
        }
        setInvalidPriceFields([])
        const peak = readRateForm(priceForm.peak)
        const offPeak = readRateForm(priceForm.offPeak)
        if (peak === null || offPeak === null) {
          setSaveMessage({ kind: 'error', text: tr('invalidPrice') })
          return
        }
        const expectedPeak = completeRate(peak)
        const expectedOffPeak = completeRate(offPeak)
        if (currentPricing?.timeBased === true
          && ratesEqual(currentPricing.peak, expectedPeak)
          && ratesEqual(currentPricing.offPeak, expectedOffPeak)) {
          setEditorOpen(false)
          setSaveMessage({ kind: 'success', text: tr('saveSuccess') })
          requestAnimationFrame(() => editPriceBtnRef.current?.focus({ preventScroll: true }))
          return
        }
        const model = editorModelKey.current
        setSaving(true)
        setSaveMessage({ kind: 'info', text: tr('saving') })
        try {
          const response = await fetch(SAVE_ROUTE, {
            method: 'POST',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ model, peak, offPeak }),
          })
          if (!response.ok) {
            const body = await response.json().catch(() => null)
            const unsupported = body?.error === 'config-not-supported'
            if (response.status === 400 || response.status === 401 || response.status === 403
              || response.status === 404 || response.status === 405 || response.status === 413
              || response.status === 429 || unsupported) {
              setSaving(false)
              setSaveMessage({ kind: 'error', text: unsupported ? tr('configNotSupported') : tr('saveFailed') })
              return
            }
          }
        } catch {
          // Saving config restarts this plugin, so the response can be cut off.
        }
        let saved = false
        const deadline = Date.now() + 8000
        while (Date.now() < deadline) {
          await new Promise(resolve => setTimeout(resolve, 500))
          const payload = await load(true)
          const pricing = payload?.currentPricing
          if (pricing?.timeBased === true
            && ratesEqual(pricing.peak, expectedPeak)
            && ratesEqual(pricing.offPeak, expectedOffPeak)) {
            saved = true
            break
          }
        }
        setSaving(false)
        if (saved) {
          setEditorOpen(false)
          setSaveMessage({ kind: 'success', text: tr('saveSuccess') })
          requestAnimationFrame(() => editPriceBtnRef.current?.focus({ preventScroll: true }))
        } else {
          setSaveMessage({ kind: 'error', text: tr('saveFailed') })
        }
      }

      const renderTable = (summary) => {
        if (summary === undefined || summary === null || !Array.isArray(summary.models) || summary.models.length === 0) {
          return h('div', { className: 'dsh-usage-cost-empty' }, tr('noData'))
        }
        const showCacheWrite = summary.models.some(model => (
          Array.isArray(model.segments) && model.segments.length > 0 ? model.segments : [{ usage: model.usage }]
        ).some(segment => (segment.usage?.cacheWriteTokens ?? 0) > 0))
        const header = h('tr', null,
          h('th', { className: 'is-left', scope: 'col' }, tr('model')),
          h('th', { scope: 'col' }, tr('cost')),
          h('th', { scope: 'col' }, tr('cacheHit')),
          h('th', { scope: 'col' }, tr('cacheMiss')),
          showCacheWrite ? h('th', { scope: 'col' }, tr('cacheWrite')) : null,
          h('th', { scope: 'col' }, tr('output')),
        )
        const rows = []
        for (const model of summary.models) {
          const segments = Array.isArray(model.segments) && model.segments.length > 0
            ? model.segments
            : [{ period: 'flat', configured: model.configured, cost: model.cost, usage: model.usage }]
          for (const segment of segments) {
            rows.push(h('tr', { key: `${model.key}:${segment.period}` },
              h('td', { className: 'is-left' },
                h('div', { className: 'dsh-usage-cost-model' }, model.model),
                h('div', { className: 'dsh-usage-cost-provider' }, model.provider),
                segment.period !== 'flat'
                  ? h('span', { className: 'dsh-usage-cost-period-tag' }, tr(segment.period))
                  : null,
              ),
              h('td', { className: segment.configured ? 'is-cost' : 'is-cost is-missing' },
                segment.configured ? formatCost(segment.cost, currency) : tr('unpricedShort'),
              ),
              h('td', null, formatInteger(segment.usage?.cacheReadTokens)),
              h('td', null, formatInteger(segment.usage?.uncachedInputTokens)),
              showCacheWrite ? h('td', null, formatInteger(segment.usage?.cacheWriteTokens)) : null,
              h('td', null, formatInteger(segment.usage?.outputTokens)),
            ))
          }
        }
        const footer = h('tr', null,
          h('td', { className: 'is-left' }, tr('total')),
          h('td', { className: summary.configured ? 'is-cost' : 'is-cost is-missing' },
            totalCostText(summary, currency, tr),
          ),
          h('td', null, formatInteger(summary.usage?.cacheReadTokens)),
          h('td', null, formatInteger(summary.usage?.uncachedInputTokens)),
          showCacheWrite ? h('td', null, formatInteger(summary.usage?.cacheWriteTokens)) : null,
          h('td', null, formatInteger(summary.usage?.outputTokens)),
        )
        return h('div', { className: 'dsh-usage-cost-table-wrap' },
          h('table', { className: 'dsh-usage-cost-table' },
            h('thead', null, header),
            h('tbody', null, rows),
            h('tfoot', null, footer),
          ),
        )
      }

      const panel = open ? createPortal(
        h('div', {
          ref: panelRef,
          id: panelId,
          className: 'dsh-usage-cost-panel',
          role: 'dialog',
          'aria-label': tr('title'),
          tabIndex: -1,
          style: { positionAnchor: anchorName },
        },
          h('div', { className: 'dsh-usage-cost-head' },
            h('div', { className: 'dsh-usage-cost-heading' },
              h('div', { className: 'dsh-usage-cost-title' }, tr('title')),
              showCurrentPeriod
                ? h('span', { className: 'dsh-usage-cost-now' },
                    `${tr('currentPeriod')} ${tr(data.currentPeriod)}`,
                  )
                : null,
            ),
            h('div', { className: 'dsh-usage-cost-actions' },
              currentModel !== null
                ? h('button', {
                    ref: editPriceBtnRef,
                    type: 'button',
                    className: 'dsh-usage-cost-textbtn',
                    'aria-expanded': editorOpen,
                    'aria-controls': `${panelId}-price-editor`,
                    onClick: onToggleEditor,
                    disabled: saving,
                  }, tr('editPrice'))
                : null,
              h('button', {
                type: 'button',
                className: 'dsh-usage-cost-textbtn',
                onClick: onRefresh,
                disabled: loading || refreshing,
              }, refreshing ? tr('refreshing') : tr('refresh')),
              h('button', {
                type: 'button',
                className: 'dsh-usage-cost-iconbtn',
                'aria-label': tr('close'),
                title: tr('close'),
                onClick: () => { setOpen(false) },
              }, '×'),
            ),
          ),
          error !== null
            ? h('div', { className: 'dsh-usage-cost-notice is-error', role: 'alert' },
                h('div', { className: 'dsh-usage-cost-notice-line' },
                  h('span', { title: error }, tr('error')),
                  h('button', {
                    type: 'button',
                    className: 'dsh-usage-cost-textbtn',
                    onClick: onRefresh,
                    disabled: refreshing,
                  }, tr('retry')),
                ),
              )
            : null,
          !hasData && loading
            ? h('div', { className: 'dsh-usage-cost-loading' }, tr('loading'))
            : null,
          hasData
            ? h(React.Fragment, null,
                h('div', { className: 'dsh-usage-cost-turn-summary' },
                  h('div', { className: 'dsh-usage-cost-turn-line' },
                    h('span', { className: 'dsh-usage-cost-turn-name' }, tr('turn')),
                    currentTurn !== null
                      ? h('span', { className: 'dsh-usage-cost-turn-meta' },
                          `${tr('turnNumber', { turn: currentTurn.turn })} · ${currentTurn.completed ? tr('completed') : tr('running')}`,
                        )
                      : null,
                    h('span', { className: 'dsh-usage-cost-turn-cost' }, costText(currentTurn, currency, tr)),
                  ),
                  currentTurn !== null && Array.isArray(currentTurn.models) && currentTurn.models.length > 0
                    ? h('div', { className: 'dsh-usage-cost-turn-tokens' },
                        `${tr('cacheHit')} ${formatInteger(currentTurn.usage?.cacheReadTokens)} · ${tr('cacheMiss')} ${formatInteger(currentTurn.usage?.uncachedInputTokens)} · ${tr('output')} ${formatInteger(currentTurn.usage?.outputTokens)}`,
                      )
                    : h('div', { className: 'dsh-usage-cost-turn-tokens' }, tr('turnUnavailable')),
                ),
                saveMessage?.kind === 'success'
                  ? h('div', { className: 'dsh-usage-cost-notice', role: 'status' }, saveMessage.text)
                  : null,
                editorOpen && currentModel !== null
                  ? h('div', {
                      id: `${panelId}-price-editor`,
                      className: 'dsh-usage-cost-editor',
                    },
                      h('div', { className: 'dsh-usage-cost-editor-head' },
                        h('div', { className: 'dsh-usage-cost-editor-title' }, tr('priceEditorTitle')),
                        h('div', { className: 'dsh-usage-cost-editor-model' }, `${tr('priceEditorModel')} ${currentModel.key}`),
                      ),
                      h('div', { id: `${panelId}-price-hint`, className: 'dsh-usage-cost-editor-hint' },
                        `${tr('priceEditorUnit', { currency })} · ${tr('priceEditorRequired')}`,
                      ),
                      currentPricing !== null && currentPricing.timeBased === false
                        ? h('div', { className: 'dsh-usage-cost-editor-note' }, tr('priceEditorFlatNote'))
                        : null,
                      h('table', { className: 'dsh-usage-cost-editor-table' },
                        h('thead', null, h('tr', null,
                          h('th', { className: 'is-left', scope: 'col' }, ''),
                          h('th', { scope: 'col' }, tr('peak')),
                          h('th', { scope: 'col' }, tr('offPeak')),
                        )),
                        h('tbody', null, priceRows.map(([field, labelKey, placeholder, required]) => h('tr', { key: field },
                          h('th', { className: 'is-left', scope: 'row' }, `${tr(labelKey)}${required ? ' *' : ''}`),
                          h('td', null, h('input', {
                            ref: node => { priceInputRefs.current[`peak:${field}`] = node },
                            className: 'dsh-usage-cost-editor-input',
                            type: 'number',
                            min: 0,
                            step: 'any',
                            inputMode: 'decimal',
                            autoComplete: 'off',
                            required,
                            readOnly: saving,
                            value: priceForm.peak[field],
                            placeholder,
                            'aria-label': `${tr('peak')} ${tr(labelKey)}`,
                            'aria-required': required ? 'true' : 'false',
                            'aria-invalid': invalidPriceFields.includes(`peak:${field}`) ? 'true' : undefined,
                            'aria-describedby': `${panelId}-price-hint`,
                            onChange: event => updatePriceField('peak', field, event.target.value),
                          })),
                          h('td', null, h('input', {
                            ref: node => { priceInputRefs.current[`offPeak:${field}`] = node },
                            className: 'dsh-usage-cost-editor-input',
                            type: 'number',
                            min: 0,
                            step: 'any',
                            inputMode: 'decimal',
                            autoComplete: 'off',
                            required,
                            readOnly: saving,
                            value: priceForm.offPeak[field],
                            placeholder,
                            'aria-label': `${tr('offPeak')} ${tr(labelKey)}`,
                            'aria-required': required ? 'true' : 'false',
                            'aria-invalid': invalidPriceFields.includes(`offPeak:${field}`) ? 'true' : undefined,
                            'aria-describedby': `${panelId}-price-hint`,
                            onChange: event => updatePriceField('offPeak', field, event.target.value),
                          })),
                        ))),
                      ),
                      saveMessage !== null && (saveMessage.kind === 'error' || saveMessage.kind === 'info')
                        ? h('div', {
                            className: `dsh-usage-cost-notice${saveMessage.kind === 'error' ? ' is-error' : ''}`,
                            role: saveMessage.kind === 'error' ? 'alert' : 'status',
                          }, saveMessage.text)
                        : null,
                      h('div', { className: 'dsh-usage-cost-editor-privacy' }, tr('priceEditorPrivacy')),
                      h('div', { className: 'dsh-usage-cost-editor-actions' },
                        h('button', {
                          type: 'button',
                          className: 'dsh-usage-cost-textbtn',
                          onClick: onToggleEditor,
                          disabled: saving,
                        }, tr('cancel')),
                        h('button', {
                          type: 'button',
                          className: 'dsh-usage-cost-savebtn',
                          onClick: onSavePrice,
                          disabled: saving,
                        }, saving ? tr('saving') : tr('save')),
                      ),
                    )
                  : null,
                selectedAllUnpriced
                  ? h('div', { className: 'dsh-usage-cost-notice', role: 'status' }, tr('pricingNotice'))
                  : selectedMissing.length > 0
                    ? h('div', { className: 'dsh-usage-cost-notice', role: 'status' }, tr('partialNotice'))
                    : null,
                h('div', { className: 'dsh-usage-cost-tabs', role: 'tablist', 'aria-label': tr('periodTabs') },
                  tabs.map(([key, label]) => h('button', {
                    key,
                    type: 'button',
                    role: 'tab',
                    id: `${panelId}-tab-${key}`,
                    'aria-controls': `${panelId}-tabpanel`,
                    'aria-selected': tab === key,
                    className: `dsh-usage-cost-tab${tab === key ? ' is-active' : ''}`,
                    onClick: () => { setTab(key) },
                  }, label)),
                ),
                h('div', {
                  id: `${panelId}-tabpanel`,
                  role: 'tabpanel',
                  'aria-labelledby': `${panelId}-tab-${tab}`,
                },
                  h('div', { className: 'dsh-usage-cost-period-head' },
                    h('span', { className: 'dsh-usage-cost-period-name' }, tr(tab === 'day' ? 'today' : tab === 'week' ? 'thisWeek' : 'thisMonth')),
                    h('span', { className: 'dsh-usage-cost-period-range' }, formatRange(selected)),
                  ),
                  renderTable(selected),
                ),
                h('div', { className: 'dsh-usage-cost-foot' },
                  missingPrices.length > 0
                    ? h('div', { className: 'dsh-usage-cost-foot-line dsh-usage-cost-foot-warn' },
                        tr('noPriceModels', {
                          models: missingPrices.map(item => (
                            item.period === 'peak' || item.period === 'offPeak'
                              ? `${item.key} (${tr(item.period)})`
                              : item.key
                          )).join(', '),
                        }),
                      )
                    : null,
                  data?.sessions?.failed > 0
                    ? h('div', { className: 'dsh-usage-cost-foot-line dsh-usage-cost-foot-warn' },
                        tr('unreadable', { count: data.sessions.failed }),
                      )
                    : null,
                  h('div', { className: 'dsh-usage-cost-foot-line' },
                    h('span', null, tr('pricingHint')),
                    typeof data.timezone === 'string' && data.timezone !== ''
                      ? h('span', null, tr('timezone', { zone: data.timezone }))
                      : null,
                    h('span', null, tr('updated', { time: updatedTime })),
                  ),
                ),
              )
            : null,
        ),
        document.body,
      ) : null

      return h('span', {
        ref: rootRef,
        className: 'dsh-usage-cost-root',
        style: { anchorName },
      },
        h('style', null, CSS),
        h('button', {
          ref: triggerRef,
          type: 'button',
          className: 'dsh-usage-cost-bar',
          'aria-haspopup': 'dialog',
          'aria-expanded': open,
          'aria-controls': panelId,
          'aria-label': barText,
          title: barText,
          onClick: () => { setOpen(value => !value) },
        },
          h('span', { className: 'dsh-usage-cost-prefix' }, tr('cost')),
          segments.map(segment => h('span', {
            key: segment.key,
            className: `dsh-usage-cost-seg${segment.emphasize ? ' is-turn' : ''}`,
          },
            h('span', { className: 'dsh-usage-cost-label' }, segment.label),
            h('span', { className: 'dsh-usage-cost-value' }, segment.value),
          )),
          error !== null
            ? h('span', { className: 'dsh-usage-cost-stale', title: error },
                h('span', { className: 'dsh-usage-cost-dot', 'aria-hidden': true }),
                tr('stale'),
              )
            : null,
          h('svg', {
            className: 'dsh-usage-cost-caret',
            viewBox: '0 0 13 14',
            width: 12,
            height: 12,
            'aria-hidden': true,
          }, h('path', {
            d: 'M3 5.5 6.5 9 10 5.5',
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.5,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
          })),
        ),
        panel,
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICTS), 'usage-cost: dictionaries')
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'usage-cost',
          order: 2,
          locale: NS,
        }, UsageCostDock))
      },
    }
  },
})
