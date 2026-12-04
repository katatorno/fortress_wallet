// .tests/rules.test.cjs
//
// What every refusal of a change has in common (Rules): the level it is shown at, warning or error. The refusals
// of each change are held by the suite of its module (see the table of suites in docs/tests.md).
// Run: tonka test fortress_wallet   (or: node .tests/rules.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");
const { ok, done } = require("./check.cjs");

const { Rules } = loadCore();

// ---------------------------------------------------------------- the level of a refusal
{
  ok("a refusal whose key starts with warn_ is a warning", ["warn_confirm_delete", "warn_prepayment_over_balance", "warn_x"].every(key =>
    Rules.level(key) === "warn" && Rules.level(new Rules.RuleError(key).key) === "warn"));
  ok("any other is an error, whatever else is in its key", ["err_value_number", "err_date", "flash_saved", "xwarn_", "err_warn_x", "warn", "Warn_x",
    "", undefined, null, 5].every(key => Rules.level(key) === "err"));
}

done();
