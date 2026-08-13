export declare function lintPermissions(
  distDir: string,
  manifestPermissions: string[],
): { errors: string[]; warnings: string[] };

export declare function runGate(): void;
