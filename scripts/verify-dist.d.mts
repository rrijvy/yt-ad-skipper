export declare const EXPECTED_PERMISSIONS: string[];
export declare const EXPECTED_HOST_PERMISSIONS: string[];

export declare function verify(distDir: string, options: { expectKey: boolean }): string[];

export declare function runGate(): void;
