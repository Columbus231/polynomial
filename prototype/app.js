let sourcePolynomials = [];
let lastHash = "";
let calculationTimer = null;

function addTerm(list, polynomialName, term = { coeff: 0, exp: 0 }) {
  const row = document.createElement("div");
  row.className = "term-row";

  const coefficient = document.createElement("input");
  coefficient.type = "number";
  coefficient.step = "any";
  coefficient.value = term.coeff;
  coefficient.placeholder = "Coefficient";
  coefficient.setAttribute("aria-label", `${polynomialName} coefficient`);
  coefficient.dataset.field = "coeff";

  const exponent = document.createElement("input");
  exponent.type = "number";
  exponent.step = "1";
  exponent.value = term.exp;
  exponent.placeholder = "Exponent";
  exponent.setAttribute("aria-label", `${polynomialName} exponent`);
  exponent.dataset.field = "exp";

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "remove-term-button";
  remove.textContent = "×";
  remove.title = "Remove term";
  remove.setAttribute("aria-label", `Remove ${polynomialName} term`);
  remove.addEventListener("click", () => row.remove());

  row.append(coefficient, exponent, remove);
  list.append(row);
}

function createPolynomial(terms = []) {
  const list = document.querySelector("#polynomialList");
  const index = list.children.length + 1;
  const card = document.createElement("section");
  card.className = "polynomial-card";
  card.dataset.polynomial = String(index);

  const heading = document.createElement("div");
  heading.className = "polynomial-card-heading";
  const title = document.createElement("div");
  title.className = "editor-title";
  const dot = document.createElement("span");
  dot.className = `poly-dot ${index % 2 === 0 ? "p2" : "p1"}`;
  const name = document.createElement("span");
  name.textContent = `P${index}`;
  const hint = document.createElement("span");
  hint.className = "hint";
  hint.textContent = "Coefficient · Exponent";
  title.append(dot, name, hint);

  const removePolynomial = document.createElement("button");
  removePolynomial.type = "button";
  removePolynomial.className = "remove-polynomial-button";
  removePolynomial.textContent = "Remove";
  removePolynomial.setAttribute("aria-label", `Remove P${index}`);
  removePolynomial.addEventListener("click", () => {
    if (list.children.length > 1) {
      card.remove();
      renumberPolynomials();
    }
  });
  heading.append(title, removePolynomial);

  const termsList = document.createElement("div");
  termsList.className = "term-list";
  termsList.dataset.terms = "";
  const addTermButton = document.createElement("button");
  addTermButton.type = "button";
  addTermButton.className = "add-term-button";
  addTermButton.textContent = "+ Add term";
  addTermButton.addEventListener("click", () => {
    addTerm(termsList, `P${card.dataset.polynomial}`);
  });

  card.append(heading, termsList, addTermButton);
  list.append(card);
  terms.forEach((term) => addTerm(termsList, `P${index}`, term));
  return card;
}

function renumberPolynomials() {
  [...document.querySelectorAll(".polynomial-card")].forEach((card, index) => {
    const number = index + 1;
    card.dataset.polynomial = String(number);
    card.querySelector(".editor-title span:nth-child(2)").textContent = `P${number}`;
    card.querySelector(".editor-title .poly-dot").className = `poly-dot ${number % 2 === 0 ? "p2" : "p1"}`;
    card.querySelector(".remove-polynomial-button").setAttribute("aria-label", `Remove P${number}`);
    card.querySelectorAll(".term-row").forEach((row) => {
      row.querySelector('[data-field="coeff"]').setAttribute("aria-label", `P${number} coefficient`);
      row.querySelector('[data-field="exp"]').setAttribute("aria-label", `P${number} exponent`);
      row.querySelector(".remove-term-button").setAttribute("aria-label", `Remove P${number} term`);
    });
  });
}

function setPolynomials(polynomials) {
  const list = document.querySelector("#polynomialList");
  list.replaceChildren();
  polynomials.forEach((terms) => createPolynomial(terms));
}

function readPolynomials() {
  const cards = [...document.querySelectorAll(".polynomial-card")];
  const maxExponent = Math.floor(2147483647 / cards.length);
  return cards.map((card, polynomialIndex) => {
    const polynomialName = `P${polynomialIndex + 1}`;
    return [...card.querySelectorAll(".term-row")].map((row, termIndex) => {
      const coefficientInput = row.querySelector('[data-field="coeff"]');
      const exponentInput = row.querySelector('[data-field="exp"]');
      const coeff = Number(coefficientInput.value);
      const exp = Number(exponentInput.value);

      if (!coefficientInput.value || !exponentInput.value || !Number.isFinite(coeff) ||
          Math.abs(coeff) > 3.4e38 || !Number.isInteger(exp) ||
          exp < -maxExponent || exp > maxExponent) {
        throw new Error(`${polynomialName} term ${termIndex + 1}: enter a finite coefficient and an integer exponent from -${maxExponent} to ${maxExponent}.`);
      }
      return { coeff, exp };
    });
  });
}

function showResult(result) {
  document.querySelector("#sumExpression").textContent = result.sum;
  document.querySelector("#productExpression").textContent = result.product;
  document.querySelector("#sumValue").textContent = result.sumValue;
  document.querySelector("#productValue").textContent = result.productValue;
  document.querySelector("#polynomialCount").textContent = result.polynomials.length;
  document.querySelector("#termCount").textContent = result.termCounts.reduce((total, count) => total + Number(count), 0);
  document.querySelector("#consoleOutput").textContent = result.output;
}

async function calculate() {
  const button = document.querySelector("#calculateButton");
  const errorMessage = document.querySelector("#inputError");
  const status = document.querySelector("#status");
  errorMessage.textContent = "";
  button.disabled = true;
  button.innerHTML = "Calculating…";

  try {
    const polynomials = readPolynomials();
    const response = await fetch("/api/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ polynomials })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "The C program could not calculate these polynomials.");
    showResult(result);
    status.className = "status";
    status.innerHTML = "<i></i><span>Calculated by polynomial.c</span>";
  } catch (error) {
    errorMessage.textContent = error.message;
    status.className = "status error";
    status.innerHTML = "<i></i><span>Calculation failed</span>";
  } finally {
    button.disabled = false;
    button.innerHTML = "Add &amp; Multiply All <span>→</span>";
  }
}

function scheduleCalculation() {
  clearTimeout(calculationTimer);
  calculationTimer = setTimeout(calculate, 350);
}

async function loadFromC() {
  const status = document.querySelector("#status");
  try {
    const response = await fetch("/api/run", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not run polynomial.c");
    if (result.sourceHash === lastHash) return;

    lastHash = result.sourceHash;
    sourcePolynomials = result.polynomialInputs;
    setPolynomials(sourcePolynomials);
    showResult(result);
    status.className = "status";
    status.innerHTML = "<i></i><span>Synced with polynomial.c</span>";
  } catch (error) {
    status.className = "status error";
    status.innerHTML = "<i></i><span>C source build error</span>";
    document.querySelector("#consoleOutput").textContent = error.message;
  }
}

document.querySelector("#addPolynomialButton").addEventListener("click", () => {
  if (document.querySelectorAll(".polynomial-card").length >= 10000) return;
  createPolynomial();
  scheduleCalculation();
});
document.querySelector("#polynomialList").addEventListener("input", scheduleCalculation);
document.querySelector("#polynomialList").addEventListener("click", (event) => {
  if (event.target.closest(".add-term-button, .remove-term-button, .remove-polynomial-button")) {
    scheduleCalculation();
  }
});
document.querySelector("#calculateButton").addEventListener("click", calculate);
document.querySelector("#resetButton").addEventListener("click", () => {
  setPolynomials(sourcePolynomials);
  calculate();
});
document.querySelector("#copyButton").addEventListener("click", async (event) => {
  await navigator.clipboard.writeText(document.querySelector("#consoleOutput").textContent);
  event.currentTarget.textContent = "Copied";
  setTimeout(() => event.currentTarget.textContent = "Copy output", 1200);
});

loadFromC();
setInterval(loadFromC, 2500);
