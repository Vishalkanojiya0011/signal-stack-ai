import { z } from "zod";

type JsonSchema = Record<string, unknown>;

/**
 * Converts the zod (v3) schemas used for AI output into the JSON Schema subset Gemini accepts
 * as `responseJsonSchema`, so the model is told the exact field names and types the app
 * validates against. Unknown zod types map to `{}` (no constraint) rather than failing;
 * zod still validates the final response.
 */
export function zodToGeminiJsonSchema(schema: z.ZodTypeAny): JsonSchema {
  const def = schema._def as { typeName?: string };

  switch (def.typeName) {
    case z.ZodFirstPartyTypeKind.ZodObject: {
      const shape = (schema as z.AnyZodObject).shape as Record<string, z.ZodTypeAny>;
      const properties: Record<string, JsonSchema> = {};
      const required: string[] = [];
      for (const [key, value] of Object.entries(shape)) {
        properties[key] = zodToGeminiJsonSchema(value);
        if (!value.isOptional()) required.push(key);
      }
      return { type: "object", properties, required };
    }
    case z.ZodFirstPartyTypeKind.ZodArray: {
      const arrayDef = (schema as z.ZodArray<z.ZodTypeAny>)._def;
      const out: JsonSchema = { type: "array", items: zodToGeminiJsonSchema(arrayDef.type) };
      if (arrayDef.minLength) out.minItems = arrayDef.minLength.value;
      if (arrayDef.maxLength) out.maxItems = arrayDef.maxLength.value;
      if (arrayDef.exactLength) {
        out.minItems = arrayDef.exactLength.value;
        out.maxItems = arrayDef.exactLength.value;
      }
      return out;
    }
    case z.ZodFirstPartyTypeKind.ZodString:
      return { type: "string" };
    case z.ZodFirstPartyTypeKind.ZodNumber: {
      const checks = (schema as z.ZodNumber)._def.checks;
      const out: JsonSchema = { type: checks.some((c) => c.kind === "int") ? "integer" : "number" };
      for (const check of checks) {
        if (check.kind === "min") out.minimum = check.value;
        if (check.kind === "max") out.maximum = check.value;
      }
      return out;
    }
    case z.ZodFirstPartyTypeKind.ZodBoolean:
      return { type: "boolean" };
    case z.ZodFirstPartyTypeKind.ZodEnum:
      return { type: "string", enum: [...(schema as z.ZodEnum<[string, ...string[]]>).options] };
    case z.ZodFirstPartyTypeKind.ZodOptional:
    case z.ZodFirstPartyTypeKind.ZodNullable:
      return zodToGeminiJsonSchema((schema as z.ZodOptional<z.ZodTypeAny>).unwrap());
    case z.ZodFirstPartyTypeKind.ZodDefault:
      return zodToGeminiJsonSchema((schema as z.ZodDefault<z.ZodTypeAny>).removeDefault());
    case z.ZodFirstPartyTypeKind.ZodEffects:
      return zodToGeminiJsonSchema((schema as z.ZodEffects<z.ZodTypeAny>).innerType());
    default:
      return {};
  }
}
