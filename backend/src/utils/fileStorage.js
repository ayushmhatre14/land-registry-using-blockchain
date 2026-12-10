const fs = require("fs");
const path = require("path");
const QRCode = require("qrcode");

const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");

function saveUploadedFile(file, prefix = "deed") {
  if (!file) return { filePath: "", originalName: "" };
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const safeName = (file.originalname || "document").replace(/[^a-zA-Z0-9._-]/g, "_");
  const fileName = `${prefix}-${Date.now()}-${safeName}`;
  const fullPath = path.join(UPLOADS_DIR, fileName);
  fs.writeFileSync(fullPath, file.buffer);
  return {
    filePath: fullPath,
    originalName: file.originalname || fileName,
  };
}

async function generatePlotQr(plotId) {
  const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "");
  const plotUrl = `${frontendUrl}/plot/${plotId}`;
  return QRCode.toDataURL(plotUrl, {
    width: 240,
    margin: 2,
    color: {
      dark: "#064e3b",
      light: "#ffffff",
    },
  });
}

module.exports = {
  saveUploadedFile,
  generatePlotQr,
};
