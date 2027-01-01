const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");

const root = __dirname;
const sourcePath = path.join(root, "polynomial.c");
const executablePath = path.join(root, "prototype-polynomial.exe");
const publicDir = path.join(root, "prototype");
let cache = null;

function runCommand(file, args, input = "") {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { cwd: root, windowsHide: true });
    let stdout = "";
    let stderr = "";

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(stderr.trim() || `Process exited with code ${code}`));
        return;
      }
      resolve(stdout);
    });
    child.stdin.end(input);
  });
}

function parseLine(line, label) {
  const match = line.match(new RegExp(`^${label}\\s*=\\s*(.*)$`));
  return match ? match[1].trim() : null;
}

function parseOutput(output) {
  const lines = output.trim().split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const result = { polynomials: [], sum: "", product: "", sumValue: "", productValue: "", termCounts: [] };

  for (const line of lines) {
    const polynomial = line.match(/^P(\d+)\s*=\s*(.*)$/);
    const termCount = line.match(/^Number of terms in P(\d+)\s*=\s*(\d+)$/);
    if (polynomial) result.polynomials[Number(polynomial[1]) - 1] = polynomial[2];
    if (termCount) result.termCounts[Number(termCount[1]) - 1] = termCount[2];
    result.sum = parseLine(line, "SUM") || result.sum;
    result.product = parseLine(line, "PRODUCT") || result.product;
    result.sumValue = parseLine(line, "SUM\\(2\\)") || result.sumValue;
    result.productValue = parseLine(line, "PRODUCT\\(2\\)") || result.productValue;
  }

  return result;
}

const defaultPolynomials = [
  [{ coeff: 3, exp: 4 }, { coeff: 2, exp: 2 }, { coeff: 5, exp: 0 }],
  [{ coeff: 4, exp: 3 }, { coeff: 2, exp: 2 }, { coeff: 1, exp: 1 }],
  [{ coeff: 1, exp: 1 }, { coeff: 1, exp: 0 }]
];

function validateTerms(value, label, maxExponent) {
  if (!Array.isArray(value)) throw new Error(`${label} must be a list of terms`);

  return value.map((term, index) => {
    if (!term || typeof term !== "object" ||
        typeof term.coeff !== "number" || !Number.isFinite(term.coeff) ||
        typeof term.exp !== "number" || !Number.isInteger(term.exp) ||
        term.exp < -maxExponent || term.exp > maxExponent ||
        Math.abs(term.coeff) > 3.4e38) {
      throw new Error(`${label} term ${index + 1} needs a finite coefficient and integer exponent`);
    }
    return { coeff: term.coeff, exp: term.exp };
  });
}

async function runPrototype(inputTerms) {
  const source = fs.readFileSync(sourcePath, "utf8");
  const sourceHash = crypto.createHash("sha256")
    .update(source)
    .update(JSON.stringify(defaultPolynomials))
    .digest("hex");

  if (!cache || cache.hash !== sourceHash) {
    await runCommand("gcc", [sourcePath, "-o", executablePath, "-lm"]);
    cache = { hash: sourceHash };
  }
  const input = [inputTerms.length, ...inputTerms.flatMap((polynomial) =>
    [polynomial.length, ...polynomial.flatMap((term) => [term.coeff, term.exp])]
  )].join("\n") + "\n";
  const output = await runCommand(executablePath, [], input);
  const result = {
    ...parseOutput(output),
    sourceHash,
    output
  };
  cache = { hash: sourceHash, result };
  return result;
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(value));
}

const server = http.createServer(async (request, response) => {
  if (request.url === "/api/run" && request.method === "GET") {
    try {
      sendJson(response, 200, {
        ...await runPrototype(defaultPolynomials),
        polynomialInputs: defaultPolynomials
      });
    } catch (error) {
      sendJson(response, 500, { error: error.message });
    }
    return;
  }

  if (request.url === "/api/run" && request.method === "POST") {
    try {
      let body = "";
      for await (const chunk of request) {
        body += chunk;
        if (body.length > 1024 * 1024) throw new Error("Request is too large");
      }
      const submitted = JSON.parse(body);
      if (!Array.isArray(submitted.polynomials) || submitted.polynomials.length < 1 ||
          submitted.polynomials.length > 10000) {
        throw new Error("Provide between 1 and 10000 polynomials");
      }
      const maxExponent = Math.floor(2147483647 / submitted.polynomials.length);
      const polynomials = submitted.polynomials.map((terms, index) =>
        validateTerms(terms, `P${index + 1}`, maxExponent)
      );
      sendJson(response, 200, await runPrototype(polynomials));
    } catch (error) {
      sendJson(response, 400, { error: error.message });
    }
    return;
  }

  let relativePath = request.url === "/" ? "index.html" : request.url.split("?")[0].replace(/^\//, "");
  const filePath = path.join(publicDir, relativePath);

  if (!filePath.startsWith(publicDir)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }

    const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript" };
    response.writeHead(200, {
      "Content-Type": types[path.extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    response.end(data);
  });
});

const port = Number(process.env.PORT || 3000);
server.listen(port, "127.0.0.1", () => {
  console.log(`Polynomial prototype running at http://127.0.0.1:${port}`);
});
