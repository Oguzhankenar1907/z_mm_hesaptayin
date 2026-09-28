export interface Entry {
    Bukrs: string;
    Knttp: string;
    Saknr: string;
}

export interface ValidationIssue {
    row: number;
    reason: "required" | "length" | "duplicate";
}

export function validateEntries(entries: Entry[]): ValidationIssue[] {
    const keys = new Set<string>();
    const issues: ValidationIssue[] = [];
    entries.forEach((entry, index) => {
        const values = [entry.Bukrs.trim(), entry.Knttp.trim(), entry.Saknr.trim()];
        if (values.some((value) => !value)) {
            issues.push({ row: index + 1, reason: "required" });
        } else if (values.some((value, field) => value.length > [4, 1, 10][field])) {
            issues.push({ row: index + 1, reason: "length" });
        } else {
            const key = JSON.stringify(values);
            if (keys.has(key)) {
                issues.push({ row: index + 1, reason: "duplicate" });
            }
            keys.add(key);
        }
    });
    return issues;
}
