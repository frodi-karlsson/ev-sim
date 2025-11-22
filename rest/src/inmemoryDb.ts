import { DB, Saved, Unsaved } from "./db.model.js";
import { AnyObject } from "./types.js";

export class InMemoryDB<T extends AnyObject> implements DB<T> {
  private data: Saved<T>[] = [];

  public newId(): string {
    return Math.random().toString(36).slice(2, 10);
  }

  async getById(id: string): Promise<Saved<T> | null> {
    const item = this.data.find((item) => item.id === id);
    return item || null;
  }

  async getAll(): Promise<Saved<T>[]> {
    return this.data;
  }

  async save(item: Unsaved<T>): Promise<Saved<T>> {
    const id = this.newId();
    const savedItem = { id, ...item } as Saved<T>;
    this.data.push(savedItem);
    return savedItem;
  }

  async update(
    id: string,
    item: Partial<Unsaved<T>>,
  ): Promise<Saved<T> | null> {
    const index = this.data.findIndex((dataItem) => dataItem.id === id);
    if (index === -1) {
      return null;
    }

    this.data[index] = {
      ...this.data[index],
      ...item,
    };

    return this.data[index];
  }

  async delete(id: string): Promise<boolean> {
    const originalLength = this.data.length;
    this.data = this.data.filter((item) => item.id !== id);
    return this.data.length < originalLength;
  }
}
