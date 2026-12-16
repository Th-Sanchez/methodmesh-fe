import { describe, expect, it, vi } from 'vitest';
import {
  filterPaletteActions,
  filterPaletteFlows,
  filterPaletteTables,
  matchesPaletteTokens,
  parsePaletteQuery,
  type PaletteActionItem,
  type PaletteFlowItem,
  type PaletteTableItem,
} from './commandPalette';

describe('commandPalette utilities', () => {
  it('parses command prefixes cleanly', () => {
    expect(parsePaletteQuery('> layout')).toEqual({ mode: 'actions', cleanQuery: 'layout' });
    expect(parsePaletteQuery('@checkout')).toEqual({ mode: 'flows', cleanQuery: 'checkout' });
    expect(parsePaletteQuery('#orders')).toEqual({ mode: 'tables', cleanQuery: 'orders' });
    expect(parsePaletteQuery('/v1/orders')).toEqual({ mode: 'routes', cleanQuery: '/v1/orders' });
    expect(parsePaletteQuery('OrderService findByCode')).toEqual({
      mode: 'all',
      cleanQuery: 'OrderService findByCode',
    });
  });

  it('matches multi-word queries case-insensitively', () => {
    expect(matchesPaletteTokens('Organizar nós Auto-Layout Canvas', 'layout canvas')).toBe(true);
    expect(matchesPaletteTokens('Organizar nós Auto-Layout Canvas', 'layout kafka')).toBe(false);
  });

  it('filters enabled actions, flows and JPA tables accurately', () => {
    const noop = vi.fn();
    const actions: PaletteActionItem[] = [
      {
        id: 'layout',
        label: 'Organizar nós (Auto-Layout)',
        group: 'Canvas',
        keywords: ['arrange', 'align'],
        onRun: noop,
      },
      {
        id: 'clear',
        label: 'Limpar Canvas',
        group: 'Canvas',
        disabled: true,
        onRun: noop,
      },
      {
        id: 'health',
        label: 'Saúde Arquitetural (Health)',
        group: 'Ferramentas',
        badge: '3 avisos',
        onRun: noop,
      },
    ];

    expect(filterPaletteActions(actions, '').map((a) => a.id)).toEqual(['layout', 'health']);
    expect(filterPaletteActions(actions, 'align').map((a) => a.id)).toEqual(['layout']);
    expect(filterPaletteActions(actions, 'health').map((a) => a.id)).toEqual(['health']);

    const flows: PaletteFlowItem[] = [
      {
        id: 'mesh:fin',
        kind: 'mesh-profile',
        label: 'Ecossistema Financeiro',
        subtitle: '3 serviços · C:/work/order-service',
        badge: 'Mesh',
        onRun: noop,
      },
      {
        id: 'repo:auth',
        kind: 'repo-flow',
        label: 'Login OAuth',
        subtitle: '.methodmesh/flows/login.methodmesh.json',
        badge: 'Repo',
        onRun: noop,
      },
    ];
    expect(filterPaletteFlows(flows, 'fin mesh').map((f) => f.id)).toEqual(['mesh:fin']);

    const tables: PaletteTableItem[] = [
      {
        tableName: 'billing_cycles',
        entityName: 'BillingCycle',
        operations: ['READ', 'WRITE'],
        methodIds: ['m1'],
        onRun: noop,
      },
      {
        tableName: 'orders',
        entityName: 'Order',
        operations: ['READ'],
        methodIds: ['m2'],
        onRun: noop,
      },
    ];
    expect(filterPaletteTables(tables, 'billing write').map((t) => t.tableName)).toEqual([
      'billing_cycles',
    ]);
  });
});
