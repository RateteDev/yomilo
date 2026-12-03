export interface SvgProblem {
  readonly message: string;
  readonly line: number;
  readonly column: number;
}

export interface ValidatedSvg {
  readonly source: string;
  readonly elementNames: string[];
  readonly attributeNames: string[];
}

export type SvgCheck =
  | { readonly kind: "valid"; readonly value: ValidatedSvg }
  | { readonly kind: "invalid"; readonly value: SvgProblem[] };
