import { describe, expect, it } from 'vitest';
import {
  analyzeDemoDatabaseImpact,
  analyzeDemoImpact,
  analyzeDemoTelemetryTrace,
  expandDemoMethodGraph,
  findDemoMethodPaths,
  getDemoArchitectureMap,
  getDemoDiagnostics,
  getDemoInitialSnapshot,
  getDemoStatus,
  searchDemoMethods,
  traceDemoDataFlow,
} from './demoRuntime';

describe('demoRuntime (zero-install playground)', () => {
  it('provides a pre-indexed multi-service Java + Kotlin mesh with cross-service edges', () => {
    const status = getDemoStatus();
    expect(status.loaded).toBe(true);
    expect(status.additionalProjectPaths).toHaveLength(1);

    const eps = searchDemoMethods('', true);
    expect(eps.methods.length).toBeGreaterThanOrEqual(4);

    const snapshot = getDemoInitialSnapshot();
    expect(snapshot.nodes.length).toBeGreaterThanOrEqual(4);
    expect(snapshot.edges.some((e) => e.isCrossService)).toBe(true);
  });

  it('supports expand, path finder, blast radius, data flow, diagnostics, and telemetry offline', () => {
    const controllerId = 'com.acme.orders.web.OrderController#createOrder(CreateOrderRequest)';
    const gatewayId = 'com.acme.billing.service.PaymentGatewayService#authorize(ChargeRequest)';

    const expanded = expandDemoMethodGraph(controllerId, 3);
    expect(expanded.edges.some((e) => e.isCrossService)).toBe(true);

    const paths = findDemoMethodPaths(controllerId, gatewayId, 6);
    expect(paths.found).toBe(true);
    expect(paths.pathCount).toBeGreaterThanOrEqual(1);

    const impact = analyzeDemoImpact(gatewayId);
    expect(impact.impactedEntryPoints.some((ep) => ep.id === controllerId)).toBe(true);

    const flow = traceDemoDataFlow(controllerId, 'req', []);
    expect(flow.totalLineMatches).toBeGreaterThan(0);

    const diags = getDemoDiagnostics();
    expect(diags.warningCount).toBeGreaterThanOrEqual(1);

    const telemetry = analyzeDemoTelemetryTrace();
    expect(telemetry.bottleneckMethodId).toBe(gatewayId);

    const archMap = getDemoArchitectureMap('service');
    expect(archMap.totalGroups).toBe(2);
    expect(archMap.edges).toHaveLength(1);
    expect(archMap.edges[0].crossServiceHttpCount).toBe(1);
    expect(archMap.edges[0].crossServiceBrokerCount).toBe(1);
    expect(archMap.edges[0].bridges).toHaveLength(2);

    const dbImpact = analyzeDemoDatabaseImpact([
      'com.acme.orders.service.OrderService#checkout(CreateOrderRequest)',
      gatewayId,
    ]);
    expect(dbImpact.tableCount).toBe(3);
    expect(dbImpact.tables.map((t) => t.tableName)).toContain('orders');
    expect(dbImpact.tables.map((t) => t.tableName)).toContain('fraud_rules');
    expect(dbImpact.tables.map((t) => t.tableName)).toContain('payment_transactions');
  });
});
