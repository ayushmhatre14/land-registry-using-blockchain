require("dotenv").config();
const mongoose = require("mongoose");
const app = require("./app");

const PORT = Number(process.env.PORT) || 5000;
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/landchain";

async function start() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log("Connected to MongoDB:", MONGODB_URI);

    app.listen(PORT, () => {
      console.log(`LandChain backend listening on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("Failed to start LandChain backend:", err.message);
    process.exit(1);
  }
}

start();
