// CRT 차트랩 터미널 — TradingView Lightweight Charts v4.2.3 컨트롤러
// 캔들 + 거래량 + EMA 20/50/200 + CRT(C1 고점·저점 가격선, C2 스윕 마커)을 그리고
// 실시간 봉 업데이트(mergeLive)를 처리한다.
import { ema, detectCrt } from './indicators.js';
import { priceDecimals, kstParts } from './utils.js';

const COLORS = {
  bg: '#0B0F14',
  text: '#9FB0C3',
  grid: 'rgba(30,37,48,0.55)',
  border: '#1E2530',
  up: '#2CE09B',
  down: '#FF5A5F',
  lime: '#C8FF3E',
  cyan: '#38C6FF',
  warn: '#F5B94B',
  slate: '#94A3B8',
  mute: '#7C8BA0',
};

const EMA_CONFIG = [
  { period: 20, color: COLORS.lime, id: 'ema20' },
  { period: 50, color: COLORS.cyan, id: 'ema50' },
  { period: 200, color: COLORS.warn, id: 'ema200' },
];

const pad2 = (n) => String(n).padStart(2, '0');

export class ChartController {
  constructor(container) {
    this.container = container;
    this.chart = null;
    this.candles = [];
    this.symbol = '';
    this.tf = '';
    this.precision = 2;
    this.overlays = { crt: true, ema: true, volume: true };
    this.crt = null;
    this.emaValues = {};
    this.priceLines = [];
    this.hoverCb = null;
    this._ro = null;
    this._build();
  }

  _build() {
    const LWC = window.LightweightCharts;
    if (!LWC) throw new Error('LightweightCharts is not loaded');

    const fmtTime = (time) => {
      const p = kstParts(new Date(time * 1000));
      return `${pad2(p.mo)}-${pad2(p.d)} ${pad2(p.h)}:${pad2(p.mi)}`;
    };
    const tickMarkFormatter = (time, tickMarkType) => {
      const p = kstParts(new Date(time * 1000));
      if (tickMarkType >= 3) return `${pad2(p.h)}:${pad2(p.mi)}`;
      if (tickMarkType === 2) return `${pad2(p.mo)}.${pad2(p.d)}`;
      return `${p.y}.${pad2(p.mo)}`;
    };

    this.chart = LWC.createChart(this.container, {
      width: this.container.clientWidth || 640,
      height: this.container.clientHeight || 480,
      layout: {
        background: { type: 'solid', color: COLORS.bg },
        textColor: COLORS.text,
        fontFamily: '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace',
        fontSize: 11,
      },
      grid: { vertLines: { color: COLORS.grid }, horzLines: { color: COLORS.grid } },
      rightPriceScale: { borderColor: COLORS.border, scaleMargins: { top: 0.08, bottom: 0.26 } },
      timeScale: {
        borderColor: COLORS.border,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
        barSpacing: 8,
        minBarSpacing: 2,
        tickMarkFormatter,
      },
      crosshair: {
        mode: LWC.CrosshairMode.Normal,
        vertLine: { color: 'rgba(200,255,62,0.42)', width: 1, style: LWC.LineStyle.Dashed, labelBackgroundColor: '#1A222B' },
        horzLine: { color: 'rgba(200,255,62,0.42)', width: 1, style: LWC.LineStyle.Dashed, labelBackgroundColor: '#1A222B' },
      },
      localization: { locale: 'ko-KR', timeFormatter: fmtTime },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: { time: true, price: false }, mouseWheel: true, pinch: true },
    });

    this.candleSeries = this.chart.addCandlestickSeries({
      upColor: COLORS.up,
      downColor: COLORS.down,
      borderVisible: false,
      wickUpColor: COLORS.up,
      wickDownColor: COLORS.down,
      priceLineVisible: true,
      priceLineColor: COLORS.lime,
      priceLineStyle: LWC.LineStyle.Dashed,
      priceLineWidth: 1,
      lastValueVisible: true,
    });

    this.volumeSeries = this.chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: 'vol',
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    });
    this.chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });

    this.emaSeries = EMA_CONFIG.map((cfg) => ({
      ...cfg,
      series: this.chart.addLineSeries({
        color: cfg.color,
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
        crosshairMarkerRadius: 0,
      }),
    }));

    this.chart.subscribeCrosshairMove((param) => {
      if (!this.hoverCb) return;
      if (!param || param.time === undefined || !param.point || param.point.x < 0 || param.point.y < 0) {
        this.hoverCb(null);
        return;
      }
      const d = param.seriesData ? param.seriesData.get(this.candleSeries) : null;
      if (!d) { this.hoverCb(null); return; }
      const v = param.seriesData.get(this.volumeSeries);
      this.hoverCb({ time: param.time, open: d.open, high: d.high, low: d.low, close: d.close, volume: v ? v.value : null });
    });

    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => {
        const w = this.container.clientWidth;
        const h = this.container.clientHeight;
        if (w > 0 && h > 0) this.chart.applyOptions({ width: w, height: h });
      });
      this._ro.observe(this.container);
    }
  }

  onHover(cb) { this.hoverCb = cb; }

  setData({ symbol, tf, candles }) {
    if (!this.chart || !Array.isArray(candles) || !candles.length) return;
    this.symbol = symbol;
    this.tf = tf;
    this.candles = candles.map((c) => ({ ...c }));
    const last = this.candles[this.candles.length - 1];
    this.precision = priceDecimals(last.close);
    this.candleSeries.applyOptions({
      priceFormat: { type: 'price', precision: this.precision, minMove: Math.pow(10, -this.precision) },
    });
    this.candleSeries.setData(this.candles.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
    this.volumeSeries.setData(this.candles.map((c) => ({
      time: c.time,
      value: c.volume,
      color: c.close >= c.open ? 'rgba(44,224,155,0.32)' : 'rgba(255,90,95,0.32)',
    })));
    this._recomputeEma();
    this._applyCrt();
    const total = this.candles.length;
    this.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, total - 110), to: total + 8 });
    this._applyVisibility();
  }

  /** 실시간으로 받은 최근 1~2봉을 기존 캔들 배열에 반영 */
  mergeLive(list) {
    if (!this.chart || !Array.isArray(list) || !list.length || !this.candles.length) return { changed: false, appended: false };
    const vr = this.chart.timeScale().getVisibleLogicalRange();
    const nearRight = vr ? vr.to >= this.candles.length - 4 : true;
    let changed = false;
    let appended = false;
    for (const c of list) {
      const last = this.candles[this.candles.length - 1];
      if (c.time === last.time) {
        const prev = last.close;
        this.candles[this.candles.length - 1] = { ...c };
        changed = changed || c.close !== prev || c.high !== last.high || c.low !== last.low || c.volume !== last.volume;
      } else if (c.time > last.time) {
        this.candles.push({ ...c });
        appended = true;
        changed = true;
      }
    }
    if (!changed) return { changed: false, appended: false };
    const last = this.candles[this.candles.length - 1];
    this.candleSeries.update({ time: last.time, open: last.open, high: last.high, low: last.low, close: last.close });
    this.volumeSeries.update({
      time: last.time,
      value: last.volume,
      color: last.close >= last.open ? 'rgba(44,224,155,0.32)' : 'rgba(255,90,95,0.32)',
    });
    this._recomputeEma();
    this._applyCrt();
    if (appended && nearRight) {
      const total = this.candles.length;
      this.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, total - 112), to: total + 8 });
    }
    return { changed: true, appended, last };
  }

  _recomputeEma() {
    const closes = this.candles.map((c) => c.close);
    this.emaValues = {};
    for (const e of this.emaSeries) {
      const vals = ema(closes, e.period);
      this.emaValues[e.id] = vals;
      const pts = [];
      for (let i = 0; i < vals.length; i++) {
        if (vals[i] !== null) pts.push({ time: this.candles[i].time, value: vals[i] });
      }
      e.series.setData(pts);
    }
  }

  getEmaLast() {
    const out = {};
    for (const e of this.emaSeries) {
      const vals = this.emaValues[e.id] || [];
      out[e.id] = vals.length ? vals[vals.length - 1] : null;
    }
    return out;
  }

  setOverlay(key, on) {
    this.overlays[key] = !!on;
    if (key === 'crt') this._applyCrt();
    this._applyVisibility();
  }

  _applyVisibility() {
    const LWC = window.LightweightCharts;
    this.emaSeries.forEach((e) => e.series.applyOptions({ visible: this.overlays.ema }));
    this.volumeSeries.applyOptions({ visible: this.overlays.volume });
    this.chart.priceScale('right').applyOptions({
      scaleMargins: this.overlays.volume ? { top: 0.08, bottom: 0.26 } : { top: 0.08, bottom: 0.04 },
    });
    this.candleSeries.applyOptions({
      priceLineStyle: LWC.LineStyle.Dashed,
    });
  }

  _clearCrtDrawings() {
    for (const line of this.priceLines) {
      try { this.candleSeries.removePriceLine(line); } catch { /* noop */ }
    }
    this.priceLines = [];
    this.candleSeries.setMarkers([]);
  }

  _addPriceLine(price, color, title) {
    const LWC = window.LightweightCharts;
    if (!Number.isFinite(price)) return;
    const line = this.candleSeries.createPriceLine({
      price,
      color,
      lineWidth: 1,
      lineStyle: LWC.LineStyle.Dashed,
      axisLabelVisible: true,
      title,
      axisLabelColor: color,
      axisLabelTextColor: '#07090B',
    });
    this.priceLines.push(line);
  }

  /** CRT 구조를 다시 판독하고 차트 위 가격선·마커를 갱신한다. */
  _applyCrt() {
    if (!this.chart) return;
    this._clearCrtDrawings();
    this.crt = detectCrt(this.candles);
    if (!this.crt || !this.overlays.crt) return;

    const { kind, sweep, candidate } = this.crt;
    const markers = [];

    if (kind === 'none' && candidate) {
      this._addPriceLine(candidate.high, COLORS.mute, 'C1? H');
      this._addPriceLine(candidate.low, COLORS.mute, 'C1? L');
      markers.push({ time: candidate.time, position: 'aboveBar', color: COLORS.mute, shape: 'circle', text: 'C1 후보', size: 1 });
    } else if (sweep) {
      const forming = kind === 'forming';
      const c1 = sweep.c1;
      if (sweep.dir === 'bearish') {
        this._addPriceLine(c1.high, COLORS.down, 'C1 High');
        this._addPriceLine(c1.low, 'rgba(44,224,155,0.55)', 'C1 Low');
      } else {
        this._addPriceLine(c1.high, 'rgba(255,90,95,0.55)', 'C1 High');
        this._addPriceLine(c1.low, COLORS.up, 'C1 Low');
      }
      markers.push({ time: c1.time, position: 'aboveBar', color: COLORS.slate, shape: 'circle', text: 'C1', size: 1 });
      if (sweep.dir === 'bullish') {
        markers.push({ time: sweep.c2.time, position: 'belowBar', color: forming ? COLORS.warn : COLORS.lime, shape: 'arrowUp', text: forming ? 'SWEEP?↑' : 'SWEEP↑', size: 2 });
      } else {
        markers.push({ time: sweep.c2.time, position: 'aboveBar', color: forming ? COLORS.warn : COLORS.down, shape: 'arrowDown', text: forming ? 'SWEEP?↓' : 'SWEEP↓', size: 2 });
      }
      if (sweep.c3) {
        markers.push({
          time: sweep.c3.time,
          position: sweep.dir === 'bullish' ? 'belowBar' : 'aboveBar',
          color: sweep.expanded ? COLORS.lime : COLORS.slate,
          shape: 'circle',
          text: sweep.expanded ? 'C3 확장' : 'C3',
          size: 1,
        });
      }
    }

    // Lightweight Charts 는 시간 오름차순 + 중복 없는 마커를 요구한다
    markers.sort((a, b) => a.time - b.time);
    const seen = new Set();
    const uniq = [];
    for (const m of markers) {
      if (!seen.has(m.time)) { seen.add(m.time); uniq.push(m); }
    }
    this.candleSeries.setMarkers(uniq);
  }

  getLastCandle() { return this.candles[this.candles.length - 1] || null; }
  getCrt() { return this.crt; }

  destroy() {
    if (this._ro) this._ro.disconnect();
    if (this.chart) { this.chart.remove(); this.chart = null; }
  }
}
