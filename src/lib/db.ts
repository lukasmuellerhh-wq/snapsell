// Dexie/IndexedDB layer has been replaced by the PostgreSQL API.
// All item + photo operations now go through:
//   /api/items           (list, create)
//   /api/items/[id]      (get, update, delete)
//   /api/items/[id]/photos        (upload)
//   /api/items/[id]/photos/[id]   (delete)
//   /api/items/[id]/photos/order  (reorder)
export {}
