const { httpError } = require("../errors");

const PG_INT_MAX = 2147483647;

// Chỉ nhận số nguyên không âm viết đầy đủ và nằm trong cột integer của PostgreSQL.
// "1abc", 1.5, 3000000000 trả về fallback (DEF-01, DEF-02).
function toInt(value, fallback = null) {
  if (typeof value !== "number" && !(typeof value === "string" && /^\d+$/.test(value))) {
    return fallback;
  }
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 && number <= PG_INT_MAX ? number : fallback;
}

function required(value, name) {
  if (value === undefined || value === null || value === "") {
    throw httpError(400, `Thiếu ${name}`);
  }
  return value;
}

module.exports = { toInt, required };
