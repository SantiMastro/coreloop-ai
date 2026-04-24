import * as fs from "fs";
import * as path from "path";

const KNOWLEDGE_DIR = path.resolve(__dirname, "knowledge");

const GENRES = [
  "Action", "Action-Adventure", "RPG", "Metroidvania", "Roguelike",
  "Platformer", "Strategy", "Simulation", "Fighting", "Shooter",
  "Horror", "Puzzle", "MOBA", "Battle Royale", "Survival",
  "Idle/Clicker", "F2P Mobile", "Narrative",
];

const DOC_TYPES = ["knowledge_base", "game_analysis", "user_upload", "template"];

function stripExtension(filename: string): string {
  return filename.replace(/\.(txt|pdf)$/, "");
}

function main() {
  const files = fs
    .readdirSync(KNOWLEDGE_DIR)
    .filter((f) => f.endsWith(".txt") || f.endsWith(".pdf"));

  if (files.length === 0) {
    console.log("No .txt or .pdf files found in scripts/knowledge/.");
    return;
  }

  let created = 0;
  let skipped = 0;

  for (const file of files) {
    const filePath = path.join(KNOWLEDGE_DIR, file);
    const metaPath = filePath.replace(/\.(txt|pdf)$/, ".meta.json");

    if (fs.existsSync(metaPath)) {
      console.log(`  Skipping (already exists): ${file}`);
      skipped++;
      continue;
    }

    const title = stripExtension(file)
      .replace(/[-_]/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());

    const meta = {
      title,
      genre: "all",
      doc_type: "knowledge_base",
    };

    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));
    console.log(`  Created: ${path.basename(metaPath)}`);
    console.log(`    title: "${title}"`);
    console.log(`    genre: "all"  (valid genres: ${GENRES.join(", ")})`);
    console.log(`    doc_type: "knowledge_base"  (valid types: ${DOC_TYPES.join(", ")})`);
    console.log();
    created++;
  }

  console.log(`\nDone. ${created} created, ${skipped} skipped.`);
  console.log("Edit the generated .meta.json files to set the correct genre and doc_type before running: npm run seed");
}

main();
