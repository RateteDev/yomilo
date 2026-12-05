export type FetchState<T> =
  | { readonly type: "available"; readonly value: T }
  | { readonly type: "missing" }
  | { readonly type: "failed"; readonly message: string }
  | { readonly type: "not-requested" };
