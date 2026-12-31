(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.DashboardData = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const records = [
    { month: "2026-01", project: "演示项目 01", customer: "示例客户 A", product: "数据分析平台", quotedAmount: 38.5, receivedAmount: 19.2, status: "执行中", progress: 50, note: "阶段一款项已到账" },
    { month: "2026-01", project: "演示项目 02", customer: "示例客户 B", product: "智能终端套件", quotedAmount: 24.0, receivedAmount: 24.0, status: "已完成", progress: 100, note: "项目验收完成" },
    { month: "2026-01", project: "演示项目 03", customer: "示例客户 C", product: "云服务订阅", quotedAmount: 16.8, receivedAmount: 5.0, status: "执行中", progress: 30, note: "按季度分期回款" },
    { month: "2026-02", project: "演示项目 04", customer: "示例客户 D", product: "业务管理系统", quotedAmount: 45.0, receivedAmount: 22.5, status: "执行中", progress: 50, note: "首期款已到账" },
    { month: "2026-02", project: "演示项目 05", customer: "示例客户 E", product: "数据分析平台", quotedAmount: 28.6, receivedAmount: 28.6, status: "已完成", progress: 100, note: "已完成交付与结算" },
    { month: "2026-02", project: "演示项目 06", customer: "示例客户 A", product: "智能终端套件", quotedAmount: 12.4, receivedAmount: 0, status: "待签约", progress: 0, note: "方案确认中" },
    { month: "2026-03", project: "演示项目 07", customer: "示例客户 F", product: "云服务订阅", quotedAmount: 32.0, receivedAmount: 16.0, status: "执行中", progress: 50, note: "服务周期内分期付款" },
    { month: "2026-03", project: "演示项目 08", customer: "示例客户 B", product: "业务管理系统", quotedAmount: 19.5, receivedAmount: 19.5, status: "已完成", progress: 100, note: "项目验收完成" },
    { month: "2026-03", project: "演示项目 09", customer: "示例客户 G", product: "数据分析平台", quotedAmount: 52.8, receivedAmount: 21.1, status: "执行中", progress: 40, note: "按里程碑回款" },
    { month: "2026-04", project: "演示项目 10", customer: "示例客户 C", product: "智能终端套件", quotedAmount: 26.4, receivedAmount: 26.4, status: "已完成", progress: 100, note: "已完成交付与结算" },
    { month: "2026-04", project: "演示项目 11", customer: "示例客户 H", product: "业务管理系统", quotedAmount: 41.2, receivedAmount: 20.6, status: "执行中", progress: 50, note: "阶段款按计划到账" },
    { month: "2026-04", project: "演示项目 12", customer: "示例客户 D", product: "云服务订阅", quotedAmount: 14.6, receivedAmount: 0, status: "待签约", progress: 0, note: "商务条款确认中" },
    { month: "2026-05", project: "演示项目 13", customer: "示例客户 E", product: "数据分析平台", quotedAmount: 36.0, receivedAmount: 18.0, status: "执行中", progress: 50, note: "首期款已到账" },
    { month: "2026-05", project: "演示项目 14", customer: "示例客户 I", product: "智能终端套件", quotedAmount: 21.8, receivedAmount: 21.8, status: "已完成", progress: 100, note: "项目验收完成" },
    { month: "2026-05", project: "演示项目 15", customer: "示例客户 F", product: "业务管理系统", quotedAmount: 47.5, receivedAmount: 14.3, status: "执行中", progress: 30, note: "按阶段确认回款" },
    { month: "2026-06", project: "演示项目 16", customer: "示例客户 G", product: "云服务订阅", quotedAmount: 18.2, receivedAmount: 18.2, status: "已完成", progress: 100, note: "服务启动并完成结算" },
    { month: "2026-06", project: "演示项目 17", customer: "示例客户 H", product: "数据分析平台", quotedAmount: 55.0, receivedAmount: 27.5, status: "执行中", progress: 50, note: "首期款已到账" },
    { month: "2026-06", project: "演示项目 18", customer: "示例客户 I", product: "智能终端套件", quotedAmount: 11.6, receivedAmount: 0, status: "待签约", progress: 0, note: "等待合同流程完成" }
  ];

  function filterRecords(source, filters) {
    const { month = "all", status = "all", search = "" } = filters || {};
    const query = search.trim().toLocaleLowerCase("zh-CN");
    return source.filter(function (record) {
      const matchesMonth = month === "all" || record.month === month;
      const matchesStatus = status === "all" || record.status === status;
      const text = [record.project, record.customer, record.product, record.note].join(" ").toLocaleLowerCase("zh-CN");
      return matchesMonth && matchesStatus && (!query || text.includes(query));
    });
  }

  function summarizeRecords(source) {
    const quotedAmount = source.reduce(function (sum, record) { return sum + record.quotedAmount; }, 0);
    const receivedAmount = source.reduce(function (sum, record) { return sum + record.receivedAmount; }, 0);
    return {
      quotedAmount: quotedAmount,
      receivedAmount: receivedAmount,
      collectionRate: quotedAmount === 0 ? 0 : receivedAmount / quotedAmount * 100,
      projectCount: source.length
    };
  }

  function buildMonthlySeries(source) {
    const months = new Map();
    source.forEach(function (record) {
      if (!months.has(record.month)) months.set(record.month, { month: record.month, quotedAmount: 0, receivedAmount: 0 });
      const item = months.get(record.month);
      item.quotedAmount += record.quotedAmount;
      item.receivedAmount += record.receivedAmount;
    });
    return Array.from(months.values()).sort(function (a, b) { return a.month.localeCompare(b.month); });
  }

  return { records: records, filterRecords: filterRecords, summarizeRecords: summarizeRecords, buildMonthlySeries: buildMonthlySeries };
});
