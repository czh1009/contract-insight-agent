import { describe, expect, it } from 'bun:test';
import { getSessionToolRegistry, getToolDefsAsJsonSchema } from '../../../tool-defs.ts';

const expenseQueryToolNames = [
  'expense_query_claim',
  'expense_query_invoice',
  'expense_query_contract',
  'expense_query_po',
  'expense_query_travel',
];

describe('finance query tool registry', () => {
  it('registers five read-only allowed tools', () => {
    const toolRegistry = getSessionToolRegistry();

    for (const toolName of expenseQueryToolNames) {
      const toolDefinition = toolRegistry.get(toolName);
      expect(toolDefinition).toBeDefined();
      expect(toolDefinition?.executionMode).toBe('registry');
      expect(toolDefinition?.safeMode).toBe('allow');
      expect(toolDefinition?.readOnly).toBe(true);
      expect(toolDefinition?.handler).not.toBeNull();
    }
  });

  it('exposes the five tools as JSON Schema', () => {
    const jsonSchemaDefinitions = getToolDefsAsJsonSchema();
    const jsonSchemaNames = new Set(jsonSchemaDefinitions.map(definition => definition.name));

    for (const toolName of expenseQueryToolNames) {
      expect(jsonSchemaNames.has(toolName)).toBe(true);
    }

    const claimToolDefinition = jsonSchemaDefinitions.find(
      definition => definition.name === 'expense_query_claim',
    );
    expect(claimToolDefinition?.inputSchema.type).toBe('object');
  });
});
