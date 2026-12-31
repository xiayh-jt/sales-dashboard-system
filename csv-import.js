(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.CsvImport = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const columns = [
    { key: "month", label: "月份" },
    { key: "project", label: "项目名称" },
    { key: "customer", label: "客户单位" },
    { key: "product", label: "核心产品" },
    { key: "quotedAmount", label: "合同报价总额（万元）" },
    { key: "receivedAmount", label: "实际到账金额（万元）" },
    { key: "status", label: "合同状态" },
    { key: "progress", label: "回款进度（%）" },
    { key: "note", label: "业务备注" }
  ];
  const allowedStatuses = new Set(["执行中", "已完成", "待签约"]);

  function parseCsv(text) {
    const source = text.replace(/^\uFEFF/, "");
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;
    let closedQuote = false;

    for (let i = 0; i < source.length; i += 1) {
      const character = source[i];

      if (inQuotes) {
        if (character === '"') {
          if (source[i + 1] === '"') {
            field += '"';
            i += 1;
          } else {
            inQuotes = false;
            closedQuote = true;
          }
        } else {
          field += character;
        }
        continue;
      }

      if (closedQuote && character !== "," && character !== "\r" && character !== "\n") {
        throw new Error("CSV 格式错误：带引号的字段后只能跟逗号或换行。");
      }

      if (character === '"') {
        if (field.length !== 0 || closedQuote) throw new Error("CSV 格式错误：引号位置不正确。");
        inQuotes = true;
      } else if (character === ",") {
        row.push(field);
        field = "";
        closedQuote = false;
      } else if (character === "\r" || character === "\n") {
        if (character === "\r" && source[i + 1] === "\n") i += 1;
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
        closedQuote = false;
      } else {
        field += character;
      }
    }

    if (inQuotes) throw new Error("CSV 格式错误：有字段的引号未闭合。");
    if (field.length > 0 || row.length > 0 || closedQuote) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  function parseAmount(value, label, rowNumber) {
    const trimmed = value.trim();
    const amount = Number(trimmed);
    if (!trimmed) throw new Error("第 " + rowNumber + " 行的“" + label + "”不能为空。");
    if (!Number.isFinite(amount) || amount < 0 || amount > 1000000000) {
      throw new Error("第 " + rowNumber + " 行的“" + label + "”必须是 0 到 10 亿之间的数字。");
    }
    return amount;
  }

  function recordsFromCsv(text) {
    if (typeof text !== "string" || text.trim() === "") throw new Error("CSV 文件为空。");
    const rows = parseCsv(text).filter(function (cells) {
      return cells.some(function (cell) { return cell.trim() !== ""; });
    });
    if (rows.length < 2) throw new Error("CSV 至少需要一行表头和一条数据。");

    const headers = rows[0].map(function (header) { return header.trim(); });
    const indexes = {};
    columns.forEach(function (column) {
      const matches = [];
      headers.forEach(function (header, index) {
        if (header === column.label) matches.push(index);
      });
      if (matches.length !== 1) {
        throw new Error(matches.length === 0
          ? "缺少必需列：“" + column.label + "”。请先下载 CSV 模板。"
          : "表头“" + column.label + "”重复，请检查 CSV。");
      }
      indexes[column.key] = matches[0];
    });

    return rows.slice(1).map(function (cells, index) {
      const rowNumber = index + 2;
      if (cells.length !== headers.length) {
        throw new Error("第 " + rowNumber + " 行的列数与表头不一致。");
      }
      const value = function (key) { return cells[indexes[key]].trim(); };
      const month = value("month");
      const project = value("project");
      const customer = value("customer");
      const product = value("product");
      const quotedAmount = parseAmount(value("quotedAmount"), "合同报价总额", rowNumber);
      const receivedAmount = parseAmount(value("receivedAmount"), "实际到账金额", rowNumber);
      const status = value("status");
      const progressText = value("progress");
      const progress = Number(progressText);

      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
        throw new Error("第 " + rowNumber + " 行的月份格式应为 YYYY-MM。");
      }
      if (!project || !customer || !product) {
        throw new Error("第 " + rowNumber + " 行的项目名称、客户单位和核心产品不能为空。");
      }
      if (receivedAmount > quotedAmount) {
        throw new Error("第 " + rowNumber + " 行的实际到账金额不能高于合同报价总额。");
      }
      if (!allowedStatuses.has(status)) {
        throw new Error("第 " + rowNumber + " 行的合同状态应为：执行中、已完成或待签约。");
      }
      if (!progressText || !Number.isFinite(progress) || progress < 0 || progress > 100) {
        throw new Error("第 " + rowNumber + " 行的回款进度应为 0 到 100 之间的数字。");
      }

      return {
        month: month,
        project: project,
        customer: customer,
        product: product,
        quotedAmount: quotedAmount,
        receivedAmount: receivedAmount,
        status: status,
        progress: progress,
        note: value("note")
      };
    });
  }

  function recordsToCsv(records, options) {
    const spreadsheetSafe = Boolean(options && options.spreadsheetSafe);
    const rows = [columns.map(function (column) { return column.label; })];
    records.forEach(function (record) {
      rows.push(columns.map(function (column) {
        const value = record[column.key];
        if (spreadsheetSafe && typeof value === "string" && /^[\s]*[=+\-@]/.test(value)) return "'" + value;
        return value;
      }));
    });
    return rows.map(function (row) {
      return row.map(function (value) {
        return '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"';
      }).join(",");
    }).join("\r\n") + "\r\n";
  }

  return {
    columns: columns,
    parseCsv: parseCsv,
    recordsFromCsv: recordsFromCsv,
    recordsToCsv: recordsToCsv
  };
});
