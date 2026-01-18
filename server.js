import express from "express";
import multer from "multer";
import sharp from "sharp";
import imghash from "imghash";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const upload = multer({ dest: "uploads/" });
const PHASH_THRESHOLD = 6;

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

/* ---------------- HELPERS ---------------- */

async function generatePHash(filePath) {
  const buffer = await sharp(filePath)
    .resize(256, 256, { fit: "inside" })
    .toBuffer();

  return await imghash.hash(buffer, 16);
}

function hammingDistance(h1, h2) {
  let dist = 0;
  for (let i = 0; i < Math.min(h1.length, h2.length); i++) {
    const xor = parseInt(h1[i], 16) ^ parseInt(h2[i], 16);
    dist += xor.toString(2).split("1").length - 1;
  }
  return dist;
}

/* ---------------- ROUTES ---------------- */

app.get("/", (req, res) => {
  res.render("index", { result: null });
});

app.post("/upload", upload.array("images"), async (req, res) => {
  try {
    console.log("FILES RECEIVED:", req.files?.length);

    if (!req.files || req.files.length === 0) {
      return res.render("index", { result: [] });
    }

    const processed = [];

    for (const file of req.files) {
      const phash = await generatePHash(file.path);
      processed.push({
        name: file.originalname,
        phash
      });
    }

    const unique = [];

    for (const img of processed) {
      let duplicate = false;
      for (const u of unique) {
        if (hammingDistance(img.phash, u.phash) <= PHASH_THRESHOLD) {
          duplicate = true;
          break;
        }
      }
      if (!duplicate) unique.push(img);
    }

    res.render("index", { result: unique });

    fs.rmSync("uploads", { recursive: true, force: true });
    fs.mkdirSync("uploads");

  } catch (err) {
    console.error(err);
    res.render("index", { result: [] });
  }
});

app.listen(3000, () => {
  console.log("✅ Server running at http://localhost:3000");
});
