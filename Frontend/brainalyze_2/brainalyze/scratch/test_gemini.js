const fs = require('fs');
const dotenv = require('dotenv');

if (fs.existsSync('.env')) {
  const envConfig = dotenv.parse(fs.readFileSync('.env'));
  for (const k in envConfig) {
    process.env[k] = envConfig[k];
  }
}

const apiKey = process.env.REACT_APP_GEMINI_API_KEY;

async function listModels() {
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`,
      { method: "GET" }
    );
    console.log("List models response status:", response.status);
    const data = await response.json();
    console.log("Models:", JSON.stringify(data, null, 2));
  } catch (error) {
    console.error("List models error:", error);
  }
}

async function testModel(modelName) {
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: "Hello, tell me a 1-sentence joke." }]
          }]
        })
      }
    );

    console.log(`Test model ${modelName} status:`, response.status);
    const text = await response.text();
    console.log("Text:", text);
  } catch (error) {
    console.error("Test model error:", error);
  }
}

async function main() {
  console.log("Listing models...");
  await listModels();
  console.log("\nTesting gemini-2.5-flash...");
  await testModel("gemini-2.5-flash");
}

main();
