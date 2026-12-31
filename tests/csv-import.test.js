"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { parseCsv, recordsFromCsv, recordsToCsv } = require("../csv-import.js");

const header = "月份,项目名称,客户单位,核心产品,合同报价总额（万元）,实际到账金额（万元）,合同状态,回款进度（%）,业务备注";

test("parses UTF-8 BOM, escaped quotes, commas, and quoted line breaks", function () {
  assert.deepEqual(parseCsv("\uFEFFa,b\r\n\"项目,甲\",\"说明 \"\"一\"\"\n二\"\r\n"), [
    ["a", "b"],
    ["项目,甲", "说明 \"一\"\n二"]
  ]);
});

test("maps template columns and validates imported values", function () {
  const records = recordsFromCsv(header + '\n2026-07,"示例项目,一",示例客户,分析平台,12.5,4.25,执行中,34,分期回款');
  assert.deepEqual(records, [{
    month: "2026-07",
    project: "示例项目,一",
    customer: "示例客户",
    product: "分析平台",
    quotedAmount: 12.5,
    receivedAmount: 4.25,
    status: "执行中",
    progress: 34,
    note: "分期回款"
  }]);
});

test("serializes records as CSV that can be imported without losing special characters", function () {
  const record = {
    month: "2026-07",
    project: '项目,"甲"',
    customer: "示例客户",
    product: "数据平台",
    quotedAmount: 12.5,
    receivedAmount: 4.25,
    status: "执行中",
    progress: 34,
    note: "第一行\r\n第二行"
  };
  assert.deepEqual(recordsFromCsv(recordsToCsv([record])), [record]);
});

test("spreadsheet-safe export escapes formula-like text without changing ordinary exports", function () {
  const record = {
    month: "2026-07",
    project: "=HYPERLINK(\"https://example.invalid\",\"click\")",
    customer: "示例客户",
    product: "数据平台",
    quotedAmount: 12.5,
    receivedAmount: 4.25,
    status: "执行中",
    progress: 34,
    note: "备注"
  };
  assert.match(recordsToCsv([record], { spreadsheetSafe: true }), /"'=HYPERLINK/);
  assert.match(recordsToCsv([record]), /"=HYPERLINK/);
});

test("rejects malformed rows, invalid statuses, and inconsistent amounts", function () {
  assert.throws(function () { recordsFromCsv(header + "\n2026-13,项目,客户,产品,10,2,执行中,20,备注"); }, /月份格式/);
  assert.throws(function () { recordsFromCsv(header + "\n2026-07,项目,客户,产品,10,11,执行中,20,备注"); }, /不能高于/);
  assert.throws(function () { recordsFromCsv(header + "\n2026-07,项目,客户,产品,10,2,其他,20,备注"); }, /合同状态/);
  assert.throws(function () { recordsFromCsv(header + "\n2026-07,项目,客户,产品,,2,执行中,20,备注"); }, /不能为空/);
  assert.throws(function () { recordsFromCsv(header + "\n2026-07,\"项目,客户,产品,10,2,执行中,20,备注"); }, /引号未闭合/);
});
