import { AnyObject } from "./types.js";

export type Saved<T> = T & {
  id: string;
};

export type Unsaved<T> = Omit<T, "id">;

export interface DB<T extends AnyObject> {
  getAll(): Promise<Saved<T>[]>;
  getById(id: string): Promise<Saved<T> | null>;
  save(item: Unsaved<T>): Promise<Saved<T>>;
  update(id: string, item: Partial<Unsaved<T>>): Promise<Saved<T> | null>;
  delete(id: string): Promise<boolean>;
  newId(): string;
}
