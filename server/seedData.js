const fs = require("fs");
const path = require("path");

function loadSeedData() {
  const srcPath = path.join(__dirname, "..", "products.js");
  const code = fs.readFileSync(srcPath, "utf8");
  const fn = new Function(
    code + "; return { PRODUCTS, STORE_HERO_SLIDES, STORE_CATEGORIES, CUSTOMER_REVIEWS };"
  );
  return fn();
}

module.exports = { loadSeedData };
