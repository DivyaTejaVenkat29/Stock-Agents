/**
 * StratTruth - Interactive Chart Rendering Engine
 * Built with TradingView Lightweight Charts
 * Handles dynamic strategy overlays, FVG boxes, BOS/CHoCH markers, and Truth/Lie badges.
 */

class StratChart {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.chart = null;
    this.candleSeries = null;
    this.volumeSeries = null;
    this.currentAssetKey = "NIFTY50";
    this.activeStrategies = new Set();
    this.overlayLines = [];
    this.activeMarkers = [];
    this.isSimulating = false;
    this.simInterval = null;

    this.initChart();
  }

  initChart() {
    this.container.innerHTML = "";

    this.chart = LightweightCharts.createChart(this.container, {
      width: this.container.clientWidth,
      height: this.container.clientHeight,
      layout: {
        background: { color: "#07090e" },
        textColor: "#94a3b8",
        fontSize: 11,
        fontFamily: "'Outfit', sans-serif"
      },
      grid: {
        vertLines: { color: "rgba(255, 255, 255, 0.03)" },
        horzLines: { color: "rgba(255, 255, 255, 0.03)" }
      },
      crosshair: {
        mode: LightweightCharts.CrosshairMode.Normal,
        vertLine: {
          color: "rgba(0, 210, 255, 0.4)",
          width: 1,
          style: LightweightCharts.LineStyle.Dashed
        },
        horzLine: {
          color: "rgba(0, 210, 255, 0.4)",
          width: 1,
          style: LightweightCharts.LineStyle.Dashed
        }
      },
      rightPriceScale: {
        borderColor: "rgba(255, 255, 255, 0.08)",
        scaleMargins: {
          top: 0.1,
          bottom: 0.2
        }
      },
      timeScale: {
        borderColor: "rgba(255, 255, 255, 0.08)",
        timeVisible: true,
        secondsVisible: false
      }
    });

    // Candlestick Series
    this.candleSeries = this.chart.addCandlestickSeries({
      upColor: "#00e676",
      downColor: "#ff3b57",
      borderUpColor: "#00e676",
      borderDownColor: "#ff3b57",
      wickUpColor: "#00e676",
      wickDownColor: "#ff3b57"
    });

    // Volume Series
    this.volumeSeries = this.chart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
      scaleMargins: {
        top: 0.82,
        bottom: 0
      }
    });

    // Handle Resize
    window.addEventListener("resize", () => {
      if (this.chart && this.container) {
        this.chart.applyOptions({
          width: this.container.clientWidth,
          height: this.container.clientHeight
        });
      }
    });

    // Load initial asset
    this.loadAsset(this.currentAssetKey);
  }

  loadAsset(assetKey) {
    this.currentAssetKey = assetKey;
    const asset = ASSETS_DATA[assetKey];
    if (!asset) return;

    this.candleSeries.setData(asset.candles);

    const volumeData = asset.candles.map((c) => ({
      time: c.time,
      value: c.volume,
      color: c.close >= c.open ? "rgba(0, 230, 118, 0.25)" : "rgba(255, 59, 87, 0.25)"
    }));
    this.volumeSeries.setData(volumeData);

    this.chart.timeScale().fitContent();

    // Re-render any currently active strategy overlays
    this.renderActiveOverlays();
  }

  toggleStrategy(stratId) {
    if (this.activeStrategies.has(stratId)) {
      this.activeStrategies.delete(stratId);
    } else {
      this.activeStrategies.add(stratId);
    }
    this.renderActiveOverlays();
    return this.activeStrategies.has(stratId);
  }

  clearAllOverlays() {
    this.activeStrategies.clear();
    this.renderActiveOverlays();
  }

  renderActiveOverlays() {
    // 1. Remove previous price lines
    this.overlayLines.forEach((line) => {
      try {
        this.candleSeries.removePriceLine(line);
      } catch (e) {}
    });
    this.overlayLines = [];

    const asset = ASSETS_DATA[this.currentAssetKey];
    if (!asset) return;

    const allSignals = generateStrategySignals(asset.candles, this.currentAssetKey);
    const activeSignals = allSignals.filter((sig) => this.activeStrategies.has(sig.stratId));

    // 2. Build Chart Markers (Truth vs Lie Badges)
    const markers = [];

    activeSignals.forEach((sig) => {
      const isTruth = sig.isTruth;
      const markerText = isTruth ? `✓ WON (${sig.rr})` : `✗ LIED (${sig.rr})`;
      const markerColor = isTruth ? "#00e676" : "#ff3b57";

      markers.push({
        time: sig.time,
        position: sig.side === "BUY" ? "belowBar" : "aboveBar",
        color: markerColor,
        shape: sig.side === "BUY" ? "arrowUp" : "arrowDown",
        text: `[${sig.stratName.slice(0, 6)}] ${markerText}`,
        size: 1.5
      });

      // Add Price Line for Key Level
      try {
        const pLine = this.candleSeries.createPriceLine({
          price: sig.level,
          color: isTruth ? "rgba(0, 230, 118, 0.6)" : "rgba(255, 59, 87, 0.6)",
          lineWidth: 1,
          lineStyle: LightweightCharts.LineStyle.Dashed,
          axisLabelVisible: true,
          title: `${sig.stratName.slice(0, 8)} (${isTruth ? 'TRUTH' : 'LIE'})`
        });
        this.overlayLines.push(pLine);
      } catch (e) {}
    });

    // Special Strategy: Support & Resistance / Prev Day Levels
    if (this.activeStrategies.has("sr")) {
      const candles = asset.candles;
      const pdh = Math.max(...candles.slice(0, 40).map((c) => c.high));
      const pdl = Math.min(...candles.slice(0, 40).map((c) => c.low));
      const openPrice = candles[0].open;

      const pdhLine = this.candleSeries.createPriceLine({
        price: pdh,
        color: "#ff5252",
        lineWidth: 2,
        lineStyle: LightweightCharts.LineStyle.Solid,
        axisLabelVisible: true,
        title: "PDH (Prev Day High)"
      });

      const pdlLine = this.candleSeries.createPriceLine({
        price: pdl,
        color: "#00e676",
        lineWidth: 2,
        lineStyle: LightweightCharts.LineStyle.Solid,
        axisLabelVisible: true,
        title: "PDL (Prev Day Low)"
      });

      const openLine = this.candleSeries.createPriceLine({
        price: openPrice,
        color: "#ffb300",
        lineWidth: 2,
        lineStyle: LightweightCharts.LineStyle.Dotted,
        axisLabelVisible: true,
        title: "Today's 09:15 Open"
      });

      this.overlayLines.push(pdhLine, pdlLine, openLine);
    }

    // Special Strategy: Auto-Fibonacci Golden Pocket (0.618 - 0.65)
    if (this.activeStrategies.has("fib")) {
      const candles = asset.candles;
      const recentHigh = Math.max(...candles.slice(-30).map((c) => c.high));
      const recentLow = Math.min(...candles.slice(-30).map((c) => c.low));
      const diff = recentHigh - recentLow;
      const gpHigh = recentLow + diff * 0.65;
      const gpLow = recentLow + diff * 0.618;

      const fibGpLine = this.candleSeries.createPriceLine({
        price: gpLow,
        color: "#ff80ab",
        lineWidth: 2,
        lineStyle: LightweightCharts.LineStyle.Dashed,
        axisLabelVisible: true,
        title: "Golden Pocket (0.618)"
      });
      this.overlayLines.push(fibGpLine);
    }

    // Sort markers by time (required by LightweightCharts)
    markers.sort((a, b) => a.time - b.time);
    this.candleSeries.setMarkers(markers);
    this.activeMarkers = markers;

    return activeSignals;
  }

  // Real-Time Ticking Simulation
  toggleSimulation(onTickCallback) {
    this.isSimulating = !this.isSimulating;

    if (this.isSimulating) {
      const asset = ASSETS_DATA[this.currentAssetKey];
      let lastCandle = { ...asset.candles[asset.candles.length - 1] };

      this.simInterval = setInterval(() => {
        // Micro price fluctuation
        const delta = (Math.random() - 0.49) * (asset.volatility * 0.08);
        const newClose = Math.round((lastCandle.close + delta) * 100) / 100;

        lastCandle = {
          time: lastCandle.time,
          open: lastCandle.open,
          high: Math.max(lastCandle.high, newClose),
          low: Math.min(lastCandle.low, newClose),
          close: newClose,
          volume: lastCandle.volume + Math.floor(Math.random() * 50)
        };

        this.candleSeries.update(lastCandle);

        if (typeof onTickCallback === "function") {
          onTickCallback(newClose, asset);
        }
      }, 400);
    } else {
      clearInterval(this.simInterval);
    }

    return this.isSimulating;
  }
}
