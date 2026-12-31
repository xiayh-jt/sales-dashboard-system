"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { records, filterRecords, summarizeRecords, buildMonthlySeries } = require("../dashboard-data.js");

test("demo records contain only the intended synthetic fields and bounded values", function () {
  assert.equal(records.length, 18);
  records.forEach(function (record) {
    assert.match(record.project, /^演示项目 \d{2}$/);
    assert.match(record.customer, /^示例客户 [A-I]$/);
    assert.ok(record.quotedAmount >= 0);
    assert.ok(record.receivedAmount >= 0);
    assert.ok(record.receivedAmount <= record.quotedAmount);
    assert.ok(record.progress >= 0 && record.progress <= 100);
    assert.ok(["执行中", "已完成", "待签约"].includes(record.status));
  });
});

test("filters combine month, status, and case-insensitive text search", function () {
  const filtered = filterRecords(records, { month: "2026-02", status: "执行中", search: "数据分析" });
  assert.equal(filtered.length, 0);

  const matching = filterRecords(records, { month: "2026-03", status: "执行中", search: "g" });
  assert.equal(matching.length, 1);
  assert.equal(matching[0].project, "演示项目 09");
});

test("summary aggregates amounts and safely handles an empty selection", function () {
  const summary = summarizeRecords([
    { quotedAmount: 10, receivedAmount: 4 },
    { quotedAmount: 20, receivedAmount: 11 }
  ]);
  assert.deepEqual(summary, { quotedAmount: 30, receivedAmount: 15, collectionRate: 50, projectCount: 2 });
  assert.deepEqual(summarizeRecords([]), { quotedAmount: 0, receivedAmount: 0, collectionRate: 0, projectCount: 0 });
});

test("monthly trend groups amounts and sorts months chronologically", function () {
  const series = buildMonthlySeries([
    { month: "2026-03", quotedAmount: 7, receivedAmount: 2 },
    { month: "2026-01", quotedAmount: 5, receivedAmount: 5 },
    { month: "2026-03", quotedAmount: 3, receivedAmount: 1 }
  ]);
  assert.deepEqual(series, [
    { month: "2026-01", quotedAmount: 5, receivedAmount: 5 },
    { month: "2026-03", quotedAmount: 10, receivedAmount: 3 }
  ]);
});
