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

// ✅ CRITICAL: Add these middleware BEFORE routes
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

// ✅ Request logging middleware (for debugging)
app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

// ✅ Ensure uploads directory exists
if (!fs.existsSync("uploads")) {
  fs.mkdirSync("uploads");
}

const upload = multer({ 
  dest: "uploads/",
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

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
  console.log("=== POST /upload received ===");
  console.log("Files received:", req.files?.length || 0);
  
  try {
    if (!req.files || req.files.length === 0) {
      console.log("⚠️ No files uploaded");
      return res.render("index", { result: [] });
    }

    console.log("Processing", req.files.length, "files...");
    
    const processed = [];
    for (const file of req.files) {
      console.log(`Processing: ${file.originalname}`);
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
        const distance = hammingDistance(img.phash, u.phash);
        if (distance <= PHASH_THRESHOLD) {
          console.log(`Duplicate detected: ${img.name} (distance: ${distance})`);
          duplicate = true;
          break;
        }
      }
      if (!duplicate) {
        unique.push(img);
      }
    }

    console.log(`✅ Result: ${unique.length} unique images out of ${processed.length}`);
    res.render("index", { result: unique });

    // ✅ Clean up uploaded files
    for (const file of req.files) {
      try {
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      } catch (cleanupErr) {
        console.error(`Failed to delete ${file.path}:`, cleanupErr);
      }
    }
  } catch (err) {
    console.error("❌ ERROR in /upload:", err);
    res.status(500).render("index", { result: [] });
  }
});

// ✅ 404 handler
app.use((req, res) => {
  res.status(404).send("404 - Not Found");
});

// ✅ Error handler
app.use((err, req, res, next) => {
  console.error("Server error:", err);
  res.status(500).send("Internal Server Error");
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✅ Server running at http://localhost:${PORT}`);
});
