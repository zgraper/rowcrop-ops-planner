import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export class DataStore {
  constructor(filePath, initialData) {
    this.filePath = filePath;
    this.initialData = initialData;
    this.state = null;
    this.writeQueue = Promise.resolve();
  }

  async init() {
    if (this.state) {
      return;
    }

    await mkdir(path.dirname(this.filePath), { recursive: true });

    try {
      const file = await readFile(this.filePath, "utf8");
      this.state = JSON.parse(file);
    } catch {
      this.state = structuredClone(this.initialData);
      await this.persist();
    }
  }

  async persist() {
    await writeFile(this.filePath, `${JSON.stringify(this.state, null, 2)}\n`, "utf8");
  }

  async read() {
    await this.init();
    return structuredClone(this.state);
  }

  async update(mutator) {
    await this.init();

    const operation = this.writeQueue.then(async () => {
      const draft = structuredClone(this.state);
      const result = await mutator(draft);
      this.state = draft;
      await this.persist();
      return result;
    });

    // Keep the queue alive even when one mutation fails with validation or auth errors.
    this.writeQueue = operation.catch(() => {});
    return operation;
  }
}
