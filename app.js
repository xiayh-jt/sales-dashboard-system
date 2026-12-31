(function () {
  "use strict";

  const data = window.DashboardData;
  const csvImport = window.CsvImport;
  const monthFilter = document.getElementById("month-filter");
  const statusFilter = document.getElementById("status-filter");
  const searchFilter = document.getElementById("search-filter");
  const recordsBody = document.getElementById("records-body");
  const emptyState = document.getElementById("empty-state");
  const chart = document.getElementById("trend-chart");
  const fileInput = document.getElementById("csv-file");
  const importFeedback = document.getElementById("import-feedback");
  const importButton = document.getElementById("import-button");
  const shareButton = document.getElementById("share-link");
  const shareHint = document.getElementById("share-hint");
  const shareOutput = document.getElementById("share-output");
  const shareUrlInput = document.getElementById("share-url");
  const maxShareBytes = 2 * 1024 * 1024;
  const maxShareUrlLength = 16000;
  let currentRecords = data.records.slice();
  let hasImportedData = false;
  let sharedView = false;
  let sortState = { key: "month", direction: "descending" };
  const formatAmount = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const formatInteger = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 });
  const monthNames = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];

  function monthLabel(month) {
    const parts = month.split("-");
    return parts[0] + "年" + Number(parts[1]) + "月";
  }

  function shortMonthLabel(month) {
    return monthNames[Number(month.slice(5, 7)) - 1];
  }

  function statusClass(status) {
    if (status === "已完成") return "status-complete";
    if (status === "待签约") return "status-pending";
    return "status-running";
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
    });
  }

  function localHostName(hostname) {
    const host = hostname.toLocaleLowerCase("en-US");
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]" || host.endsWith(".localhost");
  }

  function updateShareAvailability() {
    let reason = "";
    if (localHostName(window.location.hostname)) {
      reason = "本机地址同事无法访问；部署后每份数据会有独立的 #share= 链接片段。";
    } else if (window.location.protocol !== "https:") {
      reason = "生成分享链接需要 HTTPS 网站。";
    } else if (!window.CompressionStream || !window.DecompressionStream) {
      reason = "当前浏览器不支持分享链接编码。";
    }
    shareButton.disabled = Boolean(reason);
    shareHint.textContent = reason || "每份数据生成独立的 #share= 链接片段；链接包含记录且无访问控制，仅分享脱敏数据。";
  }

  function bytesToBase64Url(bytes) {
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(offset, offset + 0x8000));
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function base64UrlToBytes(value) {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("分享链接格式无效。");
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  async function readStreamWithLimit(stream, limit) {
    const reader = stream.getReader();
    const chunks = [];
    let length = 0;
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      length += result.value.length;
      if (length > limit) {
        await reader.cancel();
        throw new Error("分享数据超过 2 MB 限制。");
      }
      chunks.push(result.value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    chunks.forEach(function (chunk) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    });
    return bytes;
  }

  async function encodeSharePayload(records) {
    const csvBytes = new TextEncoder().encode(csvImport.recordsToCsv(records));
    if (csvBytes.length > maxShareBytes) throw new Error("数据超过 2 MB，无法生成安全可用的分享链接。");
    const stream = new Blob([csvBytes]).stream().pipeThrough(new CompressionStream("gzip"));
    const compressed = await readStreamWithLimit(stream, maxShareBytes);
    return bytesToBase64Url(compressed);
  }

  async function decodeSharePayload(payload) {
    if (!payload || payload.length > maxShareUrlLength) throw new Error("分享链接无效或数据过大。");
    const compressed = base64UrlToBytes(payload);
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
    const bytes = await readStreamWithLimit(stream, maxShareBytes);
    const csv = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return csvImport.recordsFromCsv(csv);
  }

  function populateMonthFilter(records) {
    while (monthFilter.options.length > 1) monthFilter.remove(1);
    Array.from(new Set(records.map(function (record) { return record.month; }))).sort().forEach(function (month) {
      const option = document.createElement("option");
      option.value = month;
      option.textContent = monthLabel(month);
      monthFilter.appendChild(option);
    });
    monthFilter.value = "all";
  }

  function clearFilters() {
    monthFilter.value = "all";
    statusFilter.value = "all";
    searchFilter.value = "";
  }

  function updateSourceLabels() {
    const sourceLabel = document.getElementById("source-label");
    const sourceBadge = document.getElementById("source-badge");
    const sidebarSource = document.getElementById("sidebar-source");
    const restoreButton = document.getElementById("restore-demo");
    if (sharedView) {
      sourceLabel.textContent = "分享链接只读视图 · " + formatInteger.format(currentRecords.length) + " 条记录";
      sourceBadge.textContent = "链接分享视图";
      sidebarSource.textContent = "链接只读数据";
    } else if (hasImportedData) {
      sourceLabel.textContent = "当前标签页临时数据 · " + formatInteger.format(currentRecords.length) + " 条记录";
      sourceBadge.textContent = "本地临时数据";
      sidebarSource.textContent = "当前页临时数据";
    } else {
      sourceLabel.textContent = "虚构演示数据 · 2026 年 1–6 月";
      sourceBadge.textContent = "纯演示数据";
      sidebarSource.textContent = "演示环境";
    }
    document.body.classList.toggle("shared-view", sharedView);
    importButton.disabled = sharedView;
    restoreButton.hidden = !hasImportedData || sharedView;
  }

  function showImportFeedback(message, isError) {
    importFeedback.textContent = message;
    importFeedback.classList.toggle("is-error", isError);
    importFeedback.setAttribute("role", isError ? "alert" : "status");
    importFeedback.hidden = false;
  }

  function renderMetrics(records) {
    const summary = data.summarizeRecords(records);
    document.getElementById("quoted-total").textContent = formatAmount.format(summary.quotedAmount);
    document.getElementById("received-total").textContent = formatAmount.format(summary.receivedAmount);
    document.getElementById("collection-rate").textContent = formatInteger.format(summary.collectionRate);
    document.getElementById("project-count").textContent = formatInteger.format(summary.projectCount);
  }

  function renderChart(records) {
    const series = data.buildMonthlySeries(records);
    const width = 720;
    const height = 184;
    const left = 43;
    const right = 12;
    const top = 10;
    const bottom = 27;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const max = Math.max(10, ...series.map(function (item) { return Math.max(item.quotedAmount, item.receivedAmount); }));
    const scaleMax = Math.ceil(max / 20) * 20;
    const grid = [];

    for (let i = 0; i <= 4; i += 1) {
      const y = top + plotHeight * i / 4;
      const value = scaleMax * (4 - i) / 4;
      grid.push('<line class="chart-grid" x1="' + left + '" y1="' + y + '" x2="' + (width - right) + '" y2="' + y + '"></line>');
      grid.push('<text class="chart-axis-label" x="' + (left - 8) + '" y="' + (y + 3) + '" text-anchor="end">' + formatInteger.format(value) + '</text>');
    }

    const groupWidth = series.length ? plotWidth / series.length : plotWidth;
    const barWidth = Math.min(20, groupWidth * 0.25);
    const bars = [];
    series.forEach(function (item, index) {
      const center = left + groupWidth * (index + 0.5);
      const quotedHeight = item.quotedAmount / scaleMax * plotHeight;
      const receivedHeight = item.receivedAmount / scaleMax * plotHeight;
      bars.push('<rect class="chart-bar-quoted" x="' + (center - barWidth - 2) + '" y="' + (top + plotHeight - quotedHeight) + '" width="' + barWidth + '" height="' + quotedHeight + '" rx="3"><title>' + shortMonthLabel(item.month) + ' 合同报价：' + formatAmount.format(item.quotedAmount) + ' 万元</title></rect>');
      bars.push('<rect class="chart-bar-received" x="' + (center + 2) + '" y="' + (top + plotHeight - receivedHeight) + '" width="' + barWidth + '" height="' + receivedHeight + '" rx="3"><title>' + shortMonthLabel(item.month) + ' 实际到账：' + formatAmount.format(item.receivedAmount) + ' 万元</title></rect>');
      bars.push('<text class="chart-month-label" x="' + center + '" y="' + (height - 7) + '" text-anchor="middle">' + shortMonthLabel(item.month) + '</text>');
    });

    if (series.length === 0) {
      chart.innerHTML = '<div class="empty-state"><strong>暂无趋势数据</strong><span>调整筛选条件以查看其他月份。</span></div>';
      chart.setAttribute("aria-label", "当前筛选条件下没有趋势数据");
      return;
    }

    chart.innerHTML = '<svg viewBox="0 0 ' + width + ' ' + height + '" preserveAspectRatio="none" aria-hidden="true">' + grid.join("") + bars.join("") + '</svg>';
    chart.setAttribute("aria-label", series.map(function (item) {
      return shortMonthLabel(item.month) + "报价 " + formatAmount.format(item.quotedAmount) + " 万元，到账 " + formatAmount.format(item.receivedAmount) + " 万元";
    }).join("；"));
  }

  function renderRecords(records) {
    document.getElementById("record-count").textContent = records.length + " 条记录";
    document.getElementById("export-records").disabled = records.length === 0;
    emptyState.hidden = records.length !== 0;
    recordsBody.innerHTML = records.map(function (record) {
      return '<tr>' +
        '<td>' + monthLabel(record.month) + '</td>' +
        '<td><div class="project-cell"><span class="project-name">' + escapeHtml(record.project) + '</span><span class="customer-name">' + escapeHtml(record.customer) + '</span></div></td>' +
        '<td>' + escapeHtml(record.product) + '</td>' +
        '<td class="numeric">' + formatAmount.format(record.quotedAmount) + '</td>' +
        '<td class="numeric">' + formatAmount.format(record.receivedAmount) + '</td>' +
        '<td><span class="status-pill ' + statusClass(record.status) + '">' + escapeHtml(record.status) + '</span></td>' +
        '<td><div class="progress-cell"><span class="progress-track"><span class="progress-fill" style="width:' + record.progress + '%"></span></span><span class="progress-label">' + record.progress + '%</span></div></td>' +
        '<td class="note-cell" title="' + escapeHtml(record.note) + '">' + escapeHtml(record.note) + '</td>' +
        '</tr>';
    }).join("");
  }

  function updateSortIndicators() {
    document.querySelectorAll(".sort-button").forEach(function (button) {
      const active = button.dataset.sort === sortState.key;
      const header = button.closest("th");
      header.setAttribute("aria-sort", active ? (sortState.direction === "ascending" ? "ascending" : "descending") : "none");
      button.querySelector("span").textContent = active ? (sortState.direction === "ascending" ? "↑" : "↓") : "↕";
    });
  }

  function sortedRecords(records) {
    if (!sortState.key) return records;
    const multiplier = sortState.direction === "ascending" ? 1 : -1;
    return records.slice().sort(function (a, b) {
      const left = a[sortState.key];
      const right = b[sortState.key];
      const comparison = typeof left === "number" && typeof right === "number"
        ? left - right
        : String(left).localeCompare(String(right), "zh-CN", { numeric: true });
      return comparison * multiplier;
    });
  }

  function updateDashboard() {
    const filtered = data.filterRecords(currentRecords, {
      month: monthFilter.value,
      status: statusFilter.value,
      search: searchFilter.value
    });
    renderMetrics(filtered);
    renderChart(filtered);
    renderRecords(sortedRecords(filtered));
    updateSortIndicators();
  }

  function downloadCsv(records, filename) {
    const csv = csvImport.recordsToCsv(records, { spreadsheetSafe: true });
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 0);
  }

  async function createShareLink() {
    if (!window.confirm("分享链接会包含当前记录中的项目、客户、金额和备注；任何拿到链接的人都可以查看，且没有登录或撤销机制。请只分享已脱敏数据。确定继续？")) return;
    try {
      const payload = await encodeSharePayload(currentRecords);
      const link = new URL(window.location.href);
      link.hash = "share=" + payload;
      if (link.href.length > maxShareUrlLength) throw new Error("链接过长，无法可靠分享；请减少记录或使用受控的团队数据平台。");
      shareUrlInput.value = link.href;
      shareOutput.hidden = false;
      let copied = false;
      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(link.href);
          copied = true;
        } catch {
          copied = false;
        }
      }
      if (copied) {
        showImportFeedback("分享链接已复制。请仅发送给需要查看的同事。", false);
      } else {
        shareUrlInput.focus();
        shareUrlInput.select();
        showImportFeedback("链接已生成，请复制下方链接。", false);
      }
    } catch (error) {
      showImportFeedback((error instanceof Error ? error.message : "无法生成分享链接。") + " 当前数据未上传。", true);
    }
  }

  async function loadSharedView() {
    const prefix = "#share=";
    if (!window.location.hash.startsWith(prefix)) return;
    try {
      const sharedRecords = await decodeSharePayload(window.location.hash.slice(prefix.length));
      currentRecords = sharedRecords;
      hasImportedData = true;
      sharedView = true;
      populateMonthFilter(currentRecords);
      clearFilters();
      updateSourceLabels();
      updateDashboard();
      shareOutput.hidden = true;
      showImportFeedback("此页面通过分享链接只读展示数据。链接中包含完整记录，任何拿到链接的人都能查看。", false);
    } catch (error) {
      showImportFeedback((error instanceof Error ? error.message : "无法读取分享链接。") + " 当前显示虚构演示数据。", true);
    }
  }

  async function importCsvFile(file) {
    if (!file.name.toLocaleLowerCase("zh-CN").endsWith(".csv")) {
      showImportFeedback("请选择 CSV 文件。Excel 文件请先另存为 UTF-8 CSV。", true);
      fileInput.value = "";
      return;
    }
    showImportFeedback("正在本地读取 CSV…", false);
    let importedRecords;
    try {
      const bytes = await file.arrayBuffer();
      let text;
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        throw new Error("CSV 必须使用 UTF-8 编码，请另存为 CSV UTF-8 后重试。");
      }
      importedRecords = csvImport.recordsFromCsv(text);
    } catch (error) {
      const message = error instanceof Error ? error.message : "无法读取该 CSV 文件。";
      showImportFeedback(message + " 当前看板数据未更改。", true);
      fileInput.value = "";
      return;
    }
    fileInput.value = "";
    currentRecords = importedRecords;
    hasImportedData = true;
    sharedView = false;
    shareOutput.hidden = true;
    populateMonthFilter(currentRecords);
    clearFilters();
    updateSourceLabels();
    updateDashboard();
    showImportFeedback("已导入 " + formatInteger.format(importedRecords.length) + " 条记录。数据仅暂存于当前页面，刷新后会恢复演示数据。", false);
  }

  monthFilter.addEventListener("change", updateDashboard);
  statusFilter.addEventListener("change", updateDashboard);
  searchFilter.addEventListener("input", updateDashboard);
  document.querySelectorAll(".sort-button").forEach(function (button) {
    button.addEventListener("click", function () {
      if (sortState.key === button.dataset.sort) {
        sortState.direction = sortState.direction === "ascending" ? "descending" : "ascending";
      } else {
        sortState.key = button.dataset.sort;
        sortState.direction = "ascending";
      }
      updateDashboard();
    });
  });
  document.getElementById("export-records").addEventListener("click", function () {
    const filtered = data.filterRecords(currentRecords, {
      month: monthFilter.value,
      status: statusFilter.value,
      search: searchFilter.value
    });
    if (filtered.length === 0) return;
    downloadCsv(sortedRecords(filtered), "sales-records-" + new Date().toISOString().slice(0, 10) + ".csv");
    showImportFeedback("已导出 " + formatInteger.format(filtered.length) + " 条当前筛选记录。", false);
  });
  document.getElementById("reset-filters").addEventListener("click", function () {
    clearFilters();
    updateDashboard();
  });
  document.getElementById("import-button").addEventListener("click", function () {
    fileInput.click();
  });
  fileInput.addEventListener("change", function () {
    const file = fileInput.files && fileInput.files[0];
    if (file) importCsvFile(file);
  });
  document.getElementById("download-template").addEventListener("click", function () {
    const header = csvImport.columns.map(function (column) { return column.label; }).join(",");
    const blob = new Blob(["\uFEFF" + header + "\r\n"], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sales-dashboard-template.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 0);
  });
  shareButton.addEventListener("click", createShareLink);
  document.getElementById("copy-share-link").addEventListener("click", async function () {
    try {
      await navigator.clipboard.writeText(shareUrlInput.value);
      showImportFeedback("分享链接已复制。请仅发送给需要查看的同事。", false);
    } catch {
      shareUrlInput.focus();
      shareUrlInput.select();
      showImportFeedback("自动复制失败，请手动复制选中的链接。", false);
    }
  });
  document.getElementById("restore-demo").addEventListener("click", function () {
    currentRecords = data.records.slice();
    hasImportedData = false;
    sharedView = false;
    shareOutput.hidden = true;
    populateMonthFilter(currentRecords);
    clearFilters();
    updateSourceLabels();
    updateDashboard();
    importFeedback.hidden = true;
  });
  document.querySelectorAll(".nav-link[href^='#']").forEach(function (link) {
    link.addEventListener("click", function (event) {
      event.preventDefault();
      const targetId = link.getAttribute("href").slice(1);
      document.getElementById(targetId).scrollIntoView({ behavior: "smooth", block: "start" });
      document.querySelectorAll(".nav-link").forEach(function (item) {
        const active = item === link;
        item.classList.toggle("active", active);
        if (active) item.setAttribute("aria-current", "page");
        else item.removeAttribute("aria-current");
      });
    });
  });
  document.querySelector(".brand").addEventListener("click", function (event) {
    event.preventDefault();
    window.scrollTo(0, 0);
  });
  window.addEventListener("hashchange", function () {
    loadSharedView();
  });
  populateMonthFilter(currentRecords);
  updateSourceLabels();
  updateShareAvailability();
  updateDashboard();
  loadSharedView();
})();
