/**
 * StratTruth - Application Controller
 * Handles user interactions, strategy button clicks, HUD metrics,
 * Confluence calculations, and the Real-Time Truth Log table.
 */

document.addEventListener("DOMContentLoaded", () => {
  const chart = new StratChart("chart-container");

  // DOM Elements
  const strategyListEl = document.getElementById("strategy-list");
  const assetSelectEl = document.getElementById("asset-select");
  const tfButtons = document.querySelectorAll(".tf-btn");
  const playPauseBtn = document.getElementById("btn-play-pause");
  const playIcon = document.getElementById("play-icon");
  const playText = document.getElementById("play-text");
  const resetBtn = document.getElementById("btn-reset");

  const hudTicker = document.getElementById("hud-ticker");
  const hudPrice = document.getElementById("hud-price");
  const hudChange = document.getElementById("hud-change");
  const activeTagsEl = document.getElementById("active-tags");

  const statWinsEl = document.getElementById("stat-wins");
  const statFailsEl = document.getElementById("stat-fails");
  const statWinrateEl = document.getElementById("stat-winrate");
  const truthLogTbody = document.getElementById("truth-log-tbody");

  const activeCountEl = document.getElementById("active-count");
  const confluenceBarEl = document.getElementById("confluence-bar");
  const confluenceWinrateEl = document.getElementById("confluence-winrate");

  // --- 1. Render Strategy Buttons in Sidebar ---
  function renderStrategyButtons() {
    strategyListEl.innerHTML = "";

    STRATEGY_DEFINITIONS.forEach((strat) => {
      const card = document.createElement("div");
      card.className = "strat-card";
      card.id = `strat-btn-${strat.id}`;
      card.dataset.id = strat.id;

      card.innerHTML = `
        <div class="strat-left">
          <span class="strat-icon">${strat.icon}</span>
          <div class="strat-info">
            <h4>${strat.name}</h4>
            <p>${strat.desc}</p>
          </div>
        </div>
        <div class="strat-right">
          <span class="truth-rate ${strat.baseWinrate >= 65 ? 'high' : (strat.baseWinrate >= 58 ? 'mid' : 'low')}">${strat.baseWinrate}% Acc</span>
          <div class="toggle-indicator"></div>
        </div>
      `;

      card.addEventListener("click", () => {
        const isActive = chart.toggleStrategy(strat.id);
        card.classList.toggle("active", isActive);
        updateDashboard();
      });

      strategyListEl.appendChild(card);
    });
  }

  // --- 2. Update Dashboard Metrics, HUD, and Truth Table ---
  function updateDashboard() {
    const asset = ASSETS_DATA[chart.currentAssetKey];
    if (!asset) return;

    // 1. Update HUD Price
    const lastCandle = asset.candles[asset.candles.length - 1];
    const firstCandle = asset.candles[0];
    const diff = lastCandle.close - firstCandle.open;
    const pct = ((diff / firstCandle.open) * 100).toFixed(2);

    hudTicker.textContent = asset.name;
    hudPrice.textContent = lastCandle.close.toLocaleString(undefined, { minimumFractionDigits: 2 });
    hudChange.textContent = `${diff >= 0 ? '+' : ''}${diff.toFixed(2)} (${diff >= 0 ? '+' : ''}${pct}%)`;
    hudChange.className = `hud-change ${diff >= 0 ? 'positive' : 'negative'}`;

    // Session Status (Weekends vs Mon-Fri 09:15 - 15:30 IST)
    const isCrypto = chart.currentAssetKey === 'BTCUSDT';
    const now = new Date();
    const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
    const istTime = new Date(utc + (3600000 * 5.5));
    const day = istTime.getDay();
    const timeInMins = istTime.getHours() * 60 + istTime.getMinutes();
    const isWeekday = day >= 1 && day <= 5;
    const isMarketOpen = isWeekday && (timeInMins >= (9 * 60 + 15)) && (timeInMins <= (15 * 60 + 30));

    if (isCrypto) {
      hudTime.textContent = "🟢 24/7 LIVE (Crypto Active)";
      hudTime.style.color = "var(--bullish)";
    } else if (isMarketOpen) {
      hudTime.textContent = "🟢 NSE LIVE (09:15 - 15:30 IST)";
      hudTime.style.color = "var(--bullish)";
    } else if (!isWeekday) {
      hudTime.textContent = "🔴 NSE WEEKEND: Closed (Opens Mon 09:15 IST)";
      hudTime.style.color = "var(--bearish)";
    } else {
      hudTime.textContent = "🔴 NSE CLOSED (Next: 09:15 IST)";
      hudTime.style.color = "var(--text-muted)";
    }

    // 2. Active Strategy Tags
    activeTagsEl.innerHTML = "";
    if (chart.activeStrategies.size === 0) {
      activeTagsEl.innerHTML = `<span class="tag-hint">Click a strategy button on the left to overlap chart</span>`;
    } else {
      chart.activeStrategies.forEach((sId) => {
        const sDef = STRATEGY_DEFINITIONS.find((s) => s.id === sId);
        if (sDef) {
          const tag = document.createElement("span");
          tag.className = "strat-tag";
          tag.innerHTML = `<span>${sDef.icon}</span> ${sDef.name}`;
          activeTagsEl.appendChild(tag);
        }
      });
    }

    // 3. Confluence Score Calculation
    const activeCount = chart.activeStrategies.size;
    activeCountEl.textContent = `${activeCount} Strategy${activeCount === 1 ? '' : 's'} Active`;

    let boostWinrate = 52;
    if (activeCount === 1) boostWinrate = 66;
    else if (activeCount === 2) boostWinrate = 76;
    else if (activeCount === 3) boostWinrate = 83;
    else if (activeCount >= 4) boostWinrate = 89;

    confluenceBarEl.style.width = `${boostWinrate}%`;
    confluenceWinrateEl.textContent = `Confluence Winrate: ${boostWinrate}%`;

    // 4. Populate Truth Table & Calculate Verified Stats
    const allSignals = generateStrategySignals(asset.candles, chart.currentAssetKey);
    const filteredSignals = allSignals.filter((sig) => chart.activeStrategies.has(sig.stratId));

    let wins = 0;
    let fails = 0;

    truthLogTbody.innerHTML = "";

    if (filteredSignals.length === 0) {
      truthLogTbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; color: var(--text-muted); padding: 24px;">
            Select one or more strategies above to inspect whether signals were TRUE or LYING on this chart.
          </td>
        </tr>
      `;
    } else {
      filteredSignals.forEach((sig) => {
        if (sig.isTruth) wins++;
        else fails++;

        const tr = document.createElement("tr");
        const dateStr = new Date(sig.time * 1000).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

        tr.innerHTML = `
          <td>${dateStr}</td>
          <td><strong>${sig.stratName}</strong></td>
          <td>₹${sig.level.toLocaleString(undefined, { minimumFractionDigits: 1 })}</td>
          <td style="color: ${sig.side === 'BUY' ? '#00e676' : '#ff3b57'}; font-weight: 700;">${sig.side}</td>
          <td>₹${sig.target.toFixed(1)} / ₹${sig.sl.toFixed(1)}</td>
          <td>
            <span class="outcome-badge ${sig.isTruth ? 'truth' : 'lie'}">
              ${sig.isTruth ? '✓ WON (TRUTH)' : '✗ FAILED (LIE)'}
            </span>
          </td>
          <td style="color: ${sig.isTruth ? '#00e676' : '#ff3b57'}; font-weight: 700;">${sig.rr}</td>
        `;
        truthLogTbody.appendChild(tr);
      });
    }

    statWinsEl.textContent = wins;
    statFailsEl.textContent = fails;
    const total = wins + fails;
    const winrate = total > 0 ? Math.round((wins / total) * 100) : 0;
    statWinrateEl.textContent = `${winrate}%`;
  }

  // --- 3. Asset Switcher ---
  assetSelectEl.addEventListener("change", (e) => {
    chart.loadAsset(e.target.value);
    updateDashboard();
  });

  // --- 4. Timeframe Switcher ---
  tfButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      tfButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      // Reload asset data with fresh volatility
      chart.loadAsset(chart.currentAssetKey);
      updateDashboard();
    });
  });

  // --- 5. Real-Time Tick Simulator ---
  playPauseBtn.addEventListener("click", () => {
    const isSim = chart.toggleSimulation((currentClose, asset) => {
      hudPrice.textContent = currentClose.toLocaleString(undefined, { minimumFractionDigits: 2 });
    });

    if (isSim) {
      playPauseBtn.style.background = "rgba(0, 230, 118, 0.3)";
      playIcon.textContent = "⏸";
      playText.textContent = "Ticking...";
    } else {
      playPauseBtn.style.background = "rgba(0, 230, 118, 0.15)";
      playIcon.textContent = "▶";
      playText.textContent = "Live Ticks";
    }
  });

  // Reset Button
  resetBtn.addEventListener("click", () => {
    chart.loadAsset(chart.currentAssetKey);
    updateDashboard();
  });

  // --- 6. Initial Setup & Default Active Strategy ---
  renderStrategyButtons();
  // Activate FVG & CHoCH by default to show immediate value
  chart.toggleStrategy("fvg");
  document.getElementById("strat-btn-fvg")?.classList.add("active");
  chart.toggleStrategy("choch");
  document.getElementById("strat-btn-choch")?.classList.add("active");

  updateDashboard();
});
