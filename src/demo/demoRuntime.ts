import type {
  AiAnalyzeRequest,
  AiAnalyzeResponse,
  ArchitectureBridgeDto,
  ArchitectureGroupBy,
  ArchitectureGroupEdgeDto,
  ArchitectureGroupNodeDto,
  ArchitectureMapResponse,
  DatabaseImpactResponse,
  DataFlowResponse,
  ExpandedEdgeDto,
  GitDiffResponse,
  GitRefsResponse,
  MethodDetailResponse,
  MethodDiagnosticDto,
  MethodExpandResponse,
  MethodImpactResponse,
  MethodPathsResponse,
  MethodSearchResponse,
  MethodSummaryDto,
  ProjectDiagnosticsResponse,
  ProjectLoadResponse,
  ProjectStatusResponse,
  StacktraceResolveResponse,
  TableAccessDto,
  TableImpactSummaryDto,
  TelemetryTraceResponse,
  TypeDetailResponse,
} from '../types/api';
import type { CanvasSnapshot } from '../utils/canvasStorage';

const DEMO_INDEXED_AT = '2026-12-06T20:00:00.000Z';
export const DEMO_PROJECT_PATH = 'demo://ecommerce-mesh';
export const DEMO_PROJECT_NAME = 'orders-service (+1 mesh · Demo)';

const METHOD_DETAILS: Record<string, MethodDetailResponse> = {
  'com.acme.orders.web.OrderController#createOrder(CreateOrderRequest)': {
    id: 'com.acme.orders.web.OrderController#createOrder(CreateOrderRequest)',
    declaringTypeFqn: 'com.acme.orders.web.OrderController',
    className: 'OrderController',
    packageName: 'com.acme.orders.web',
    methodName: 'createOrder',
    signature: 'createOrder(CreateOrderRequest)',
    returnType: 'OrderReceipt',
    isConstructor: false,
    isEntryPoint: true,
    entryPointKind: 'HTTP',
    httpRoute: 'POST /api/orders',
    typeKind: 'CLASS',
    typeAnnotations: ['RestController', 'RequestMapping'],
    annotations: ['PostMapping'],
    effectBadges: [],
    filePath: 'orders-service/src/main/java/com/acme/orders/web/OrderController.java',
    startLine: 18,
    endLine: 23,
    sourceCode: `@PostMapping
public OrderReceipt createOrder(@Valid @RequestBody CreateOrderRequest req) {
    log.info("Creating order for customer {}", req.customerId());
    return orderService.checkout(req);
}`,
    outgoingCalls: [
      {
        callId: 'c1',
        relativeLine: 4,
        startColumn: 12,
        endColumn: 38,
        methodName: 'checkout',
        expression: 'orderService.checkout(req)',
        targetMethodId: 'com.acme.orders.service.OrderService#checkout(CreateOrderRequest)',
        resolvedTargets: [
          {
            methodId: 'com.acme.orders.service.OrderService#checkout(CreateOrderRequest)',
            className: 'OrderService',
            packageName: 'com.acme.orders.service',
          },
        ],
        resolutionKind: 'DIRECT',
        isProjectCode: true,
      },
    ],
    incomingCallers: [],
    classFields: [
      {
        name: 'orderService',
        typeName: 'OrderService',
        typeFqn: 'com.acme.orders.service.OrderService',
        modifiers: ['private', 'final'],
        annotations: [],
        isProjectType: true,
      },
    ],
    referencedTypes: [
      {
        fqn: 'com.acme.orders.service.OrderService',
        simpleName: 'OrderService',
        packageName: 'com.acme.orders.service',
        kind: 'CLASS',
        annotations: ['Service'],
        filePath: 'orders-service/src/main/java/com/acme/orders/service/OrderService.java',
        startLine: 1,
        endLine: 50,
      },
    ],
    diagnostics: [],
  },

  'com.acme.orders.job.OrderSyncJob#reconcilePending()': {
    id: 'com.acme.orders.job.OrderSyncJob#reconcilePending()',
    declaringTypeFqn: 'com.acme.orders.job.OrderSyncJob',
    className: 'OrderSyncJob',
    packageName: 'com.acme.orders.job',
    methodName: 'reconcilePending',
    signature: 'reconcilePending()',
    returnType: 'void',
    isConstructor: false,
    isEntryPoint: true,
    entryPointKind: 'SCHEDULED',
    httpRoute: null,
    typeKind: 'CLASS',
    typeAnnotations: ['Component'],
    annotations: ['Scheduled'],
    effectBadges: [],
    filePath: 'orders-service/src/main/java/com/acme/orders/job/OrderSyncJob.java',
    startLine: 15,
    endLine: 22,
    sourceCode: `@Scheduled(fixedDelay = 60_000)
public void reconcilePending() {
    for (CreateOrderRequest pending : pendingQueue.drain()) {
        orderService.checkout(pending);
    }
}`,
    outgoingCalls: [
      {
        callId: 'c-job-1',
        relativeLine: 4,
        startColumn: 9,
        endColumn: 39,
        methodName: 'checkout',
        expression: 'orderService.checkout(pending)',
        targetMethodId: 'com.acme.orders.service.OrderService#checkout(CreateOrderRequest)',
        resolvedTargets: [
          {
            methodId: 'com.acme.orders.service.OrderService#checkout(CreateOrderRequest)',
            className: 'OrderService',
            packageName: 'com.acme.orders.service',
          },
        ],
        resolutionKind: 'DIRECT',
        isProjectCode: true,
      },
    ],
    incomingCallers: [],
    classFields: [],
    referencedTypes: [],
    diagnostics: [],
  },

  'com.acme.orders.service.OrderService#checkout(CreateOrderRequest)': {
    id: 'com.acme.orders.service.OrderService#checkout(CreateOrderRequest)',
    declaringTypeFqn: 'com.acme.orders.service.OrderService',
    className: 'OrderService',
    packageName: 'com.acme.orders.service',
    methodName: 'checkout',
    signature: 'checkout(CreateOrderRequest)',
    returnType: 'OrderReceipt',
    isConstructor: false,
    isEntryPoint: false,
    entryPointKind: 'NONE',
    httpRoute: null,
    typeKind: 'CLASS',
    typeAnnotations: ['Service'],
    annotations: ['Transactional'],
    effectBadges: ['@Transactional', 'HTTP:Feign', 'Kafka'],
    filePath: 'orders-service/src/main/java/com/acme/orders/service/OrderService.java',
    startLine: 24,
    endLine: 34,
    sourceCode: `@Transactional
public OrderReceipt checkout(CreateOrderRequest req) {
    Order order = Order.fromRequest(req);
    PaymentResult payment = billingClient.charge(new ChargeRequest(order.id(), req.amount()));
    order.markPaid(payment.transactionId());
    Order saved = orderRepository.save(order);
    kafkaTemplate.send("orders.completed", saved.id());
    return OrderReceipt.of(saved, payment);
}`,
    outgoingCalls: [
      {
        callId: 'c2',
        relativeLine: 4,
        startColumn: 29,
        endColumn: 94,
        methodName: 'charge',
        expression: 'billingClient.charge(new ChargeRequest(order.id(), req.amount()))',
        targetMethodId: 'com.acme.billing.web.PaymentController#charge(ChargeRequest)',
        resolvedTargets: [
          {
            methodId: 'com.acme.billing.web.PaymentController#charge(ChargeRequest)',
            className: 'PaymentController',
            packageName: 'com.acme.billing.web',
          },
        ],
        resolutionKind: 'CROSS_SERVICE',
        isProjectCode: true,
      },
      {
        callId: 'c3',
        relativeLine: 6,
        startColumn: 19,
        endColumn: 46,
        methodName: 'save',
        expression: 'orderRepository.save(order)',
        targetMethodId: 'com.acme.orders.repo.OrderRepository#save(Order)',
        resolvedTargets: [
          {
            methodId: 'com.acme.orders.repo.OrderRepository#save(Order)',
            className: 'OrderRepository',
            packageName: 'com.acme.orders.repo',
          },
        ],
        resolutionKind: 'DIRECT',
        isProjectCode: true,
      },
      {
        callId: 'c4',
        relativeLine: 7,
        startColumn: 5,
        endColumn: 55,
        methodName: 'send',
        expression: 'kafkaTemplate.send("orders.completed", saved.id())',
        targetMethodId: 'com.acme.billing.messaging.NotificationConsumer#onOrderCompleted(String)',
        resolvedTargets: [
          {
            methodId: 'com.acme.billing.messaging.NotificationConsumer#onOrderCompleted(String)',
            className: 'NotificationConsumer',
            packageName: 'com.acme.billing.messaging',
          },
        ],
        resolutionKind: 'CROSS_SERVICE',
        isProjectCode: true,
      },
    ],
    incomingCallers: [],
    classFields: [
      {
        name: 'billingClient',
        typeName: 'BillingClient',
        typeFqn: 'com.acme.orders.client.BillingClient',
        modifiers: ['private', 'final'],
        annotations: [],
        isProjectType: false,
      },
      {
        name: 'orderRepository',
        typeName: 'OrderRepository',
        typeFqn: 'com.acme.orders.repo.OrderRepository',
        modifiers: ['private', 'final'],
        annotations: [],
        isProjectType: true,
      },
    ],
    referencedTypes: [],
    diagnostics: [
      {
        code: 'HTTP_INSIDE_TRANSACTION',
        severity: 'WARNING',
        title: 'Chamada HTTP externa dentro de @Transactional',
        detail:
          'billingClient.charge(...) executa I/O de rede enquanto mantém a transação JDBC aberta, podendo esgotar o pool de conexões sob latência.',
        relativeLine: 4,
        methodId: 'com.acme.orders.service.OrderService#checkout(CreateOrderRequest)',
        className: 'OrderService',
        methodName: 'checkout',
      },
    ],
  },

  'com.acme.orders.repo.OrderRepository#save(Order)': {
    id: 'com.acme.orders.repo.OrderRepository#save(Order)',
    declaringTypeFqn: 'com.acme.orders.repo.OrderRepository',
    className: 'OrderRepository',
    packageName: 'com.acme.orders.repo',
    methodName: 'save',
    signature: 'save(Order)',
    returnType: 'Order',
    isConstructor: false,
    isEntryPoint: false,
    entryPointKind: 'NONE',
    httpRoute: null,
    typeKind: 'INTERFACE',
    typeAnnotations: ['Repository'],
    annotations: ['Modifying'],
    effectBadges: ['@Repository', '@Modifying'],
    filePath: 'orders-service/src/main/java/com/acme/orders/repo/OrderRepository.java',
    startLine: 8,
    endLine: 11,
    sourceCode: `@Repository
public interface OrderRepository extends JpaRepository<Order, String> {
    @Modifying
    Order save(Order order);
}`,
    outgoingCalls: [],
    incomingCallers: [],
    classFields: [],
    referencedTypes: [],
    diagnostics: [],
  },

  'com.acme.billing.web.PaymentController#charge(ChargeRequest)': {
    id: 'com.acme.billing.web.PaymentController#charge(ChargeRequest)',
    declaringTypeFqn: 'com.acme.billing.web.PaymentController',
    className: 'PaymentController',
    packageName: 'com.acme.billing.web',
    methodName: 'charge',
    signature: 'charge(ChargeRequest)',
    returnType: 'PaymentResult',
    isConstructor: false,
    isEntryPoint: true,
    entryPointKind: 'HTTP',
    httpRoute: 'POST /api/payments/charge',
    typeKind: 'CLASS',
    typeAnnotations: ['RestController', 'RequestMapping'],
    annotations: ['PostMapping'],
    effectBadges: ['Kotlin'],
    filePath: 'billing-service/src/main/kotlin/com/acme/billing/web/PaymentController.kt',
    startLine: 12,
    endLine: 17,
    sourceCode: `@PostMapping("/charge")
fun charge(@RequestBody request: ChargeRequest): PaymentResult {
    return paymentGatewayService.authorize(request)
}`,
    outgoingCalls: [
      {
        callId: 'c-pay-1',
        relativeLine: 3,
        startColumn: 12,
        endColumn: 52,
        methodName: 'authorize',
        expression: 'paymentGatewayService.authorize(request)',
        targetMethodId: 'com.acme.billing.service.PaymentGatewayService#authorize(ChargeRequest)',
        resolvedTargets: [
          {
            methodId: 'com.acme.billing.service.PaymentGatewayService#authorize(ChargeRequest)',
            className: 'PaymentGatewayService',
            packageName: 'com.acme.billing.service',
          },
        ],
        resolutionKind: 'DIRECT',
        isProjectCode: true,
      },
    ],
    incomingCallers: [],
    classFields: [],
    referencedTypes: [],
    diagnostics: [],
  },

  'com.acme.billing.service.PaymentGatewayService#authorize(ChargeRequest)': {
    id: 'com.acme.billing.service.PaymentGatewayService#authorize(ChargeRequest)',
    declaringTypeFqn: 'com.acme.billing.service.PaymentGatewayService',
    className: 'PaymentGatewayService',
    packageName: 'com.acme.billing.service',
    methodName: 'authorize',
    signature: 'authorize(ChargeRequest)',
    returnType: 'PaymentResult',
    isConstructor: false,
    isEntryPoint: false,
    entryPointKind: 'NONE',
    httpRoute: null,
    typeKind: 'CLASS',
    typeAnnotations: ['Service'],
    annotations: ['Retryable'],
    effectBadges: ['@Retryable', 'Kotlin'],
    filePath: 'billing-service/src/main/kotlin/com/acme/billing/service/PaymentGatewayService.kt',
    startLine: 16,
    endLine: 25,
    sourceCode: `@Retryable(maxAttempts = 3)
fun authorize(request: ChargeRequest): PaymentResult {
    val riskScore = fraudEngine.evaluate(request.orderId, request.amount)
    if (riskScore > 0.85) {
        throw PaymentDeclinedException(request.orderId)
    }
    val txId = acquirerClient.capture(request.amount)
    return PaymentResult(txId, "APPROVED")
}`,
    outgoingCalls: [],
    incomingCallers: [],
    classFields: [],
    referencedTypes: [],
    diagnostics: [],
  },

  'com.acme.billing.messaging.NotificationConsumer#onOrderCompleted(String)': {
    id: 'com.acme.billing.messaging.NotificationConsumer#onOrderCompleted(String)',
    declaringTypeFqn: 'com.acme.billing.messaging.NotificationConsumer',
    className: 'NotificationConsumer',
    packageName: 'com.acme.billing.messaging',
    methodName: 'onOrderCompleted',
    signature: 'onOrderCompleted(String)',
    returnType: 'void',
    isConstructor: false,
    isEntryPoint: true,
    entryPointKind: 'KAFKA',
    httpRoute: null,
    typeKind: 'CLASS',
    typeAnnotations: ['Component'],
    annotations: ['KafkaListener'],
    effectBadges: ['@KafkaListener', 'Kotlin'],
    filePath: 'billing-service/src/main/kotlin/com/acme/billing/messaging/NotificationConsumer.kt',
    startLine: 10,
    endLine: 16,
    sourceCode: `@KafkaListener(topics = ["orders.completed"], groupId = "billing-notifications")
fun onOrderCompleted(orderId: String) {
    val receipt = receiptBuilder.build(orderId)
    emailDispatcher.sendReceipt(receipt)
}`,
    outgoingCalls: [],
    incomingCallers: [],
    classFields: [],
    referencedTypes: [],
    diagnostics: [],
  },
};

function toSummary(detail: MethodDetailResponse): MethodSummaryDto {
  return {
    id: detail.id,
    className: detail.className,
    packageName: detail.packageName,
    methodName: detail.methodName,
    signature: detail.signature,
    returnType: detail.returnType,
    isConstructor: detail.isConstructor,
    isEntryPoint: detail.isEntryPoint,
    entryPointKind: detail.entryPointKind,
    httpRoute: detail.httpRoute,
    typeKind: detail.typeKind,
    typeAnnotations: detail.typeAnnotations,
    effectBadges: detail.effectBadges,
    filePath: detail.filePath,
    startLine: detail.startLine,
    endLine: detail.endLine,
  };
}

// Wire incomingCallers dynamically from outgoingCalls so Blast Radius & Callers popovers stay 100% consistent
const ALL_METHODS_LIST = Object.values(METHOD_DETAILS);
for (const caller of ALL_METHODS_LIST) {
  for (const call of caller.outgoingCalls) {
    for (const target of call.resolvedTargets) {
      const targetDetail = METHOD_DETAILS[target.methodId];
      if (targetDetail && !targetDetail.incomingCallers.some((c) => c.id === caller.id)) {
        targetDetail.incomingCallers.push(toSummary(caller));
      }
    }
  }
}

const ALL_SUMMARIES = ALL_METHODS_LIST.map(toSummary);
const ENTRY_POINTS = ALL_SUMMARIES.filter((m) => m.isEntryPoint);

const DEMO_STATS = {
  fileCount: 7,
  typeCount: 7,
  methodCount: ALL_METHODS_LIST.length,
  entryPointCount: ENTRY_POINTS.length,
  warningCount: 0,
  diagnosticWarningCount: ALL_METHODS_LIST.flatMap((m) => m.diagnostics ?? []).filter(
    (d) => d.severity === 'WARNING',
  ).length,
};

export function getDemoStatus(): ProjectStatusResponse {
  return {
    loaded: true,
    projectName: DEMO_PROJECT_NAME,
    projectPath: DEMO_PROJECT_PATH,
    sourceRoots: [
      'orders-service/src/main/java',
      'billing-service/src/main/kotlin',
    ],
    indexedAt: DEMO_INDEXED_AT,
    stats: DEMO_STATS,
    includeTests: false,
    additionalProjectPaths: ['demo://billing-service'],
  };
}

export function getDemoLoadResponse(): ProjectLoadResponse {
  return {
    projectName: DEMO_PROJECT_NAME,
    projectPath: DEMO_PROJECT_PATH,
    sourceRoots: [
      'orders-service/src/main/java',
      'billing-service/src/main/kotlin',
    ],
    indexedAt: DEMO_INDEXED_AT,
    stats: DEMO_STATS,
    entryPoints: ENTRY_POINTS,
    warnings: [],
    includeTests: false,
    additionalProjectPaths: ['demo://billing-service'],
  };
}

export function getDemoInitialSnapshot(): CanvasSnapshot {
  return {
    nodes: [
      {
        id: 'com.acme.orders.web.OrderController#createOrder(CreateOrderRequest)',
        position: { x: 60, y: 120 },
      },
      {
        id: 'com.acme.orders.service.OrderService#checkout(CreateOrderRequest)',
        position: { x: 640, y: 110 },
      },
      {
        id: 'com.acme.billing.web.PaymentController#charge(ChargeRequest)',
        position: { x: 1320, y: 40 },
      },
      {
        id: 'com.acme.billing.messaging.NotificationConsumer#onOrderCompleted(String)',
        position: { x: 1320, y: 310 },
      },
    ],
    edges: [
      {
        source: 'com.acme.orders.web.OrderController#createOrder(CreateOrderRequest)',
        relativeLine: 4,
        target: 'com.acme.orders.service.OrderService#checkout(CreateOrderRequest)',
      },
      {
        source: 'com.acme.orders.service.OrderService#checkout(CreateOrderRequest)',
        relativeLine: 4,
        target: 'com.acme.billing.web.PaymentController#charge(ChargeRequest)',
        isCrossService: true,
      },
      {
        source: 'com.acme.orders.service.OrderService#checkout(CreateOrderRequest)',
        relativeLine: 7,
        target: 'com.acme.billing.messaging.NotificationConsumer#onOrderCompleted(String)',
        isCrossService: true,
      },
    ],
    collapsedNodeIds: [],
    notes: [],
    groupBy: 'module',
    updatedAt: DEMO_INDEXED_AT,
  };
}

export function searchDemoMethods(
  query?: string,
  onlyEntryPoints = false,
  limit = 100,
): MethodSearchResponse {
  const pool = onlyEntryPoints ? ENTRY_POINTS : ALL_SUMMARIES;
  const tokens = (query ?? '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const filtered = pool.filter((m) => {
    if (tokens.length === 0) return true;
    const hay =
      `${m.className} ${m.methodName} ${m.signature} ${m.packageName} ${m.httpRoute ?? ''} ${m.id}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
  return {
    totalMatches: filtered.length,
    methods: filtered.slice(0, limit),
  };
}

export function getDemoMethodDetail(methodId: string): MethodDetailResponse {
  const found = METHOD_DETAILS[methodId];
  if (!found) {
    throw new Error(`Método não encontrado no dataset Demo: ${methodId}`);
  }
  return found;
}

export function expandDemoMethodGraph(
  rootMethodId: string,
  maxDepth = 2,
  maxNodes = 30,
): MethodExpandResponse {
  const root = getDemoMethodDetail(rootMethodId);
  const visited = new Map<string, MethodDetailResponse>([[root.id, root]]);
  const edges: ExpandedEdgeDto[] = [];
  const queue: Array<{ method: MethodDetailResponse; depth: number }> = [
    { method: root, depth: 0 },
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.depth >= maxDepth) continue;
    for (const call of cur.method.outgoingCalls) {
      for (const target of call.resolvedTargets) {
        const targetMethod = METHOD_DETAILS[target.methodId];
        if (!targetMethod) continue;
        if (!visited.has(targetMethod.id) && visited.size < maxNodes) {
          visited.set(targetMethod.id, targetMethod);
          queue.push({ method: targetMethod, depth: cur.depth + 1 });
        }
        edges.push({
          sourceMethodId: cur.method.id,
          relativeLine: call.relativeLine,
          targetMethodId: targetMethod.id,
          isAsyncEvent: call.resolutionKind === 'EVENT_LISTENER',
          isCrossService: call.resolutionKind === 'CROSS_SERVICE',
        });
      }
    }
  }

  return {
    rootMethodId: root.id,
    maxDepth,
    truncated: false,
    methods: [...visited.values()],
    edges,
  };
}

export function analyzeDemoImpact(
  targetMethodId: string,
  maxDepth = 6,
  maxNodes = 40,
): MethodImpactResponse {
  const target = getDemoMethodDetail(targetMethodId);
  const visited = new Map<string, MethodDetailResponse>([[target.id, target]]);
  const edges: ExpandedEdgeDto[] = [];
  const queue: Array<{ method: MethodDetailResponse; depth: number }> = [
    { method: target, depth: 0 },
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.depth >= maxDepth) continue;
    for (const callerSummary of cur.method.incomingCallers) {
      const caller = METHOD_DETAILS[callerSummary.id];
      if (!caller) continue;
      if (!visited.has(caller.id) && visited.size < maxNodes) {
        visited.set(caller.id, caller);
        queue.push({ method: caller, depth: cur.depth + 1 });
      }
      for (const call of caller.outgoingCalls) {
        if (call.resolvedTargets.some((t) => t.methodId === cur.method.id)) {
          edges.push({
            sourceMethodId: caller.id,
            relativeLine: call.relativeLine,
            targetMethodId: cur.method.id,
            isAsyncEvent: call.resolutionKind === 'EVENT_LISTENER',
            isCrossService: call.resolutionKind === 'CROSS_SERVICE',
          });
        }
      }
    }
  }

  const methods = [...visited.values()];
  return {
    targetMethodId,
    maxDepth,
    truncated: false,
    affectedCallerCount: Math.max(0, methods.length - 1),
    impactedEntryPoints: methods.filter((m) => m.isEntryPoint).map(toSummary),
    methods,
    edges,
  };
}

export function findDemoMethodPaths(
  fromMethodId: string,
  toMethodId: string,
  maxDepth = 8,
): MethodPathsResponse {
  const queue: string[][] = [[fromMethodId]];
  const paths: string[][] = [];

  while (queue.length > 0 && paths.length < 5) {
    const path = queue.shift()!;
    if (path.length - 1 >= maxDepth) continue;
    const last = METHOD_DETAILS[path[path.length - 1]];
    if (!last) continue;
    for (const call of last.outgoingCalls) {
      for (const t of call.resolvedTargets) {
        if (path.includes(t.methodId)) continue;
        const next = [...path, t.methodId];
        if (t.methodId === toMethodId) {
          paths.push(next);
        } else {
          queue.push(next);
        }
      }
    }
  }

  const methods = new Map<string, MethodDetailResponse>();
  const edges: ExpandedEdgeDto[] = [];
  for (const path of paths) {
    for (let i = 0; i < path.length; i++) {
      const m = METHOD_DETAILS[path[i]];
      if (m) methods.set(m.id, m);
      if (i < path.length - 1 && m) {
        const call = m.outgoingCalls.find((c) =>
          c.resolvedTargets.some((rt) => rt.methodId === path[i + 1]),
        );
        if (call) {
          edges.push({
            sourceMethodId: m.id,
            relativeLine: call.relativeLine,
            targetMethodId: path[i + 1],
            isAsyncEvent: call.resolutionKind === 'EVENT_LISTENER',
            isCrossService: call.resolutionKind === 'CROSS_SERVICE',
          });
        }
      }
    }
  }

  return {
    fromMethodId,
    toMethodId,
    found: paths.length > 0,
    pathCount: paths.length,
    truncated: false,
    paths,
    methods: [...methods.values()],
    edges,
  };
}

export function traceDemoDataFlow(
  methodId: string,
  symbol: string,
  canvasMethodIds: string[],
): DataFlowResponse {
  const allowed = new Set(canvasMethodIds.length > 0 ? canvasMethodIds : Object.keys(METHOD_DETAILS));
  allowed.add(methodId);
  const regex = new RegExp(`\\b${symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
  const nodes: DataFlowResponse['nodes'] = [];
  let totalLineMatches = 0;

  for (const id of allowed) {
    const m = METHOD_DETAILS[id];
    if (!m) continue;
    const lines: DataFlowResponse['nodes'][number]['lines'] = [];
    const srcLines = m.sourceCode.split('\n');
    srcLines.forEach((text, idx) => {
      if (regex.test(text)) {
        const role =
          idx <= 1
            ? 'DECLARED'
            : text.includes('return ')
              ? 'RETURNED'
              : text.includes('(')
                ? 'PASSED'
                : 'READ';
        lines.push({ relativeLine: idx + 1, role, symbol });
      }
    });
    if (lines.length > 0) {
      totalLineMatches += lines.length;
      nodes.push({ methodId: id, trackedSymbols: [symbol], lines });
    }
  }

  return {
    rootMethodId: methodId,
    rootSymbol: symbol,
    nodeCount: nodes.length,
    totalLineMatches,
    nodes,
  };
}

export function getDemoDiagnostics(): ProjectDiagnosticsResponse {
  const diagnostics: MethodDiagnosticDto[] = ALL_METHODS_LIST.flatMap(
    (m) => m.diagnostics ?? [],
  );
  return {
    totalCount: diagnostics.length,
    warningCount: diagnostics.filter((d) => d.severity === 'WARNING').length,
    infoCount: diagnostics.filter((d) => d.severity === 'INFO').length,
    packageCycles: [],
    diagnostics,
  };
}

export function getDemoArchitectureMap(
  requestedGroupBy?: ArchitectureGroupBy,
): ArchitectureMapResponse {
  const groupBy: ArchitectureGroupBy = requestedGroupBy ?? 'service';

  const groupIdOf = (m: MethodDetailResponse): string => {
    if (groupBy === 'package') {
      return m.packageName || '(default)';
    }
    const normalized = m.filePath.replace(/\\/g, '/');
    const srcIdx = normalized.indexOf('/src/');
    if (srcIdx > 0) {
      return normalized.slice(0, srcIdx);
    }
    return 'orders-service';
  };

  const groups = new Map<
    string,
    {
      types: Set<string>;
      methods: MethodDetailResponse[];
      entryPoints: MethodSummaryDto[];
      warningCount: number;
    }
  >();

  for (const m of ALL_METHODS_LIST) {
    const gid = groupIdOf(m);
    let acc = groups.get(gid);
    if (!acc) {
      acc = { types: new Set(), methods: [], entryPoints: [], warningCount: 0 };
      groups.set(gid, acc);
    }
    acc.types.add(m.declaringTypeFqn);
    acc.methods.push(m);
    if (m.isEntryPoint) {
      acc.entryPoints.push(toSummary(m));
    }
    acc.warningCount += (m.diagnostics ?? []).filter((d) => d.severity === 'WARNING').length;
  }

  const edgesMap = new Map<string, ArchitectureGroupEdgeDto>();
  const seenBridges = new Set<string>();

  for (const src of ALL_METHODS_LIST) {
    const srcGroup = groupIdOf(src);
    for (const call of src.outgoingCalls) {
      if (!call.isProjectCode) continue;
      for (const rt of call.resolvedTargets) {
        const tgt = METHOD_DETAILS[rt.methodId];
        if (!tgt) continue;
        const tgtGroup = groupIdOf(tgt);
        if (srcGroup === tgtGroup) continue;

        const bridgeKey = `${src.id}::${call.relativeLine}::${tgt.id}`;
        if (seenBridges.has(bridgeKey)) continue;
        seenBridges.add(bridgeKey);

        const edgeId = `${srcGroup}->${tgtGroup}`;
        let edge = edgesMap.get(edgeId);
        if (!edge) {
          edge = {
            id: edgeId,
            sourceGroupId: srcGroup,
            targetGroupId: tgtGroup,
            totalCount: 0,
            directCallCount: 0,
            eventCount: 0,
            crossServiceHttpCount: 0,
            crossServiceBrokerCount: 0,
            bridges: [],
          };
          edgesMap.set(edgeId, edge);
        }

        let kind: ArchitectureBridgeDto['kind'] = 'DIRECT';
        let detail: string | null = call.methodName;
        if (call.resolutionKind === 'CROSS_SERVICE') {
          if (tgt.entryPointKind === 'KAFKA' || tgt.entryPointKind === 'RABBIT') {
            kind = 'CROSS_SERVICE_BROKER';
            detail = tgt.entryPointKind === 'KAFKA' ? 'Kafka: orders.completed' : 'RabbitMQ';
            edge.crossServiceBrokerCount += 1;
          } else {
            kind = 'CROSS_SERVICE_HTTP';
            detail = tgt.httpRoute ?? 'HTTP';
            edge.crossServiceHttpCount += 1;
          }
        } else if (call.resolutionKind === 'EVENT_LISTENER') {
          kind = 'EVENT';
          detail = 'Spring Event';
          edge.eventCount += 1;
        } else {
          edge.directCallCount += 1;
        }

        edge.totalCount += 1;
        edge.bridges.push({
          sourceMethodId: src.id,
          sourceClassName: src.className,
          sourceMethodName: src.methodName,
          relativeLine: call.relativeLine,
          targetMethodId: tgt.id,
          targetClassName: tgt.className,
          targetMethodName: tgt.methodName,
          kind,
          detail,
        });
      }
    }
  }

  const nodes: ArchitectureGroupNodeDto[] = [...groups.entries()].map(([id, acc]) => ({
    id,
    label: id,
    kind: groupBy,
    typeCount: acc.types.size,
    methodCount: acc.methods.length,
    entryPointCount: acc.entryPoints.length,
    warningCount: acc.warningCount,
    topEntryPoints: acc.entryPoints.slice(0, 6),
  }));

  const edges = [...edgesMap.values()];
  return {
    groupBy,
    totalGroups: nodes.length,
    totalEdges: edges.length,
    totalBridges: edges.reduce((sum, e) => sum + e.totalCount, 0),
    nodes,
    edges,
  };
}

export function analyzeDemoDatabaseImpact(methodIds: string[]): DatabaseImpactResponse {
  const checkoutId = 'com.acme.orders.service.OrderService#checkout(CreateOrderRequest)';
  const authorizeId = 'com.acme.billing.service.PaymentGatewayService#authorize(ChargeRequest)';
  const consumerId = 'com.acme.billing.messaging.NotificationConsumer#onOrderCompleted(String)';

  const demoCatalog: Record<string, TableAccessDto[]> = {
    [checkoutId]: [
      {
        tableName: 'orders',
        entityName: 'OrderEntity',
        entityFqn: 'com.acme.orders.model.OrderEntity',
        operation: 'WRITE',
        repositoryClassName: 'OrderRepository',
        repositoryMethodName: 'save',
        methodId: checkoutId,
        className: 'OrderService',
        methodName: 'checkout',
        relativeLine: 3,
      },
    ],
    [authorizeId]: [
      {
        tableName: 'fraud_rules',
        entityName: 'FraudRule',
        entityFqn: 'com.acme.billing.model.FraudRule',
        operation: 'READ',
        repositoryClassName: 'FraudRuleRepository',
        repositoryMethodName: 'findActiveRules',
        methodId: authorizeId,
        className: 'PaymentGatewayService',
        methodName: 'authorize',
        relativeLine: 3,
      },
      {
        tableName: 'payment_transactions',
        entityName: 'PaymentTransaction',
        entityFqn: 'com.acme.billing.model.PaymentTransaction',
        operation: 'WRITE',
        repositoryClassName: 'PaymentTransactionRepository',
        repositoryMethodName: 'save',
        methodId: authorizeId,
        className: 'PaymentGatewayService',
        methodName: 'authorize',
        relativeLine: 5,
      },
    ],
    [consumerId]: [
      {
        tableName: 'notifications',
        entityName: 'NotificationLog',
        entityFqn: 'com.acme.billing.model.NotificationLog',
        operation: 'WRITE',
        repositoryClassName: 'NotificationRepository',
        repositoryMethodName: 'save',
        methodId: consumerId,
        className: 'NotificationConsumer',
        methodName: 'onOrderCompleted',
        relativeLine: 3,
      },
    ],
  };

  const targetIds = methodIds.length > 0 ? methodIds : Object.keys(demoCatalog);
  const accessesByMethodId: Record<string, TableAccessDto[]> = {};
  const byTable = new Map<
    string,
    {
      tableName: string;
      entityName: string;
      entityFqn: string | null;
      readCount: number;
      writeCount: number;
      methodIds: Set<string>;
    }
  >();

  for (const id of targetIds) {
    const list = demoCatalog[id];
    if (!list || list.length === 0) continue;
    accessesByMethodId[id] = list;
    for (const acc of list) {
      let entry = byTable.get(acc.tableName);
      if (!entry) {
        entry = {
          tableName: acc.tableName,
          entityName: acc.entityName,
          entityFqn: acc.entityFqn,
          readCount: 0,
          writeCount: 0,
          methodIds: new Set(),
        };
        byTable.set(acc.tableName, entry);
      }
      if (acc.operation === 'WRITE') entry.writeCount += 1;
      else entry.readCount += 1;
      entry.methodIds.add(id);
    }
  }

  const tables: TableImpactSummaryDto[] = [...byTable.values()].map((entry) => ({
    tableName: entry.tableName,
    entityName: entry.entityName,
    entityFqn: entry.entityFqn,
    operations: [
      ...(entry.readCount > 0 ? (['READ'] as const) : []),
      ...(entry.writeCount > 0 ? (['WRITE'] as const) : []),
    ],
    readCount: entry.readCount,
    writeCount: entry.writeCount,
    methodIds: [...entry.methodIds],
  }));

  return {
    analyzedMethodCount: targetIds.length,
    tableCount: tables.length,
    tables,
    accessesByMethodId,
  };
}

export function analyzeDemoTelemetryTrace(): TelemetryTraceResponse {
  const c1 = METHOD_DETAILS['com.acme.orders.web.OrderController#createOrder(CreateOrderRequest)'];
  const c2 = METHOD_DETAILS['com.acme.orders.service.OrderService#checkout(CreateOrderRequest)'];
  const c3 = METHOD_DETAILS['com.acme.billing.web.PaymentController#charge(ChargeRequest)'];
  const c4 = METHOD_DETAILS['com.acme.billing.service.PaymentGatewayService#authorize(ChargeRequest)'];
  return {
    format: 'OTLP',
    totalTraceDurationMs: 480,
    totalSpans: 4,
    matchedSpans: 4,
    bottleneckMethodId: c4.id,
    methods: [
      {
        methodId: c1.id,
        totalDurationMs: 480,
        selfDurationMs: 12,
        spanCount: 1,
        sharePercent: 100,
        isBottleneck: false,
        hasError: false,
        method: c1,
      },
      {
        methodId: c2.id,
        totalDurationMs: 460,
        selfDurationMs: 45,
        spanCount: 1,
        sharePercent: 95.8,
        isBottleneck: false,
        hasError: false,
        method: c2,
      },
      {
        methodId: c3.id,
        totalDurationMs: 390,
        selfDurationMs: 15,
        spanCount: 1,
        sharePercent: 81.2,
        isBottleneck: false,
        hasError: false,
        method: c3,
      },
      {
        methodId: c4.id,
        totalDurationMs: 375,
        selfDurationMs: 375,
        spanCount: 1,
        sharePercent: 78.1,
        isBottleneck: true,
        hasError: false,
        method: c4,
      },
    ],
    edges: [
      { sourceMethodId: c1.id, relativeLine: 4, targetMethodId: c2.id },
      { sourceMethodId: c2.id, relativeLine: 4, targetMethodId: c3.id, isCrossService: true },
      { sourceMethodId: c3.id, relativeLine: 3, targetMethodId: c4.id },
    ],
  };
}

export function getDemoTypeDetail(fqn: string): TypeDetailResponse {
  const methods = ALL_METHODS_LIST.filter((m) => m.declaringTypeFqn === fqn);
  const first = methods[0];
  if (!first) {
    throw new Error(`Tipo não encontrado no Demo: ${fqn}`);
  }
  return {
    fqn,
    simpleName: first.className,
    packageName: first.packageName,
    kind: first.typeKind,
    isAbstract: first.typeKind === 'INTERFACE',
    filePath: first.filePath,
    startLine: 1,
    endLine: first.endLine + 2,
    annotations: first.typeAnnotations,
    superClass: null,
    interfaces: [],
    fields: first.classFields,
    methods: methods.map(toSummary),
    sourceCode: first.sourceCode,
  };
}

export function resolveDemoStacktrace(): StacktraceResolveResponse {
  const c1 = METHOD_DETAILS['com.acme.orders.web.OrderController#createOrder(CreateOrderRequest)'];
  const c2 = METHOD_DETAILS['com.acme.orders.service.OrderService#checkout(CreateOrderRequest)'];
  const c4 = METHOD_DETAILS['com.acme.billing.service.PaymentGatewayService#authorize(ChargeRequest)'];
  return {
    exceptionHeader: 'PaymentDeclinedException: Fraud score exceeded threshold (Demo)',
    totalFrames: 3,
    matchedCount: 3,
    frames: [
      {
        frameIndex: 0,
        rawLine: 'at com.acme.billing.service.PaymentGatewayService.authorize(PaymentGatewayService.kt:20)',
        className: 'com.acme.billing.service.PaymentGatewayService',
        methodName: 'authorize',
        fileName: 'PaymentGatewayService.kt',
        fileLine: 20,
        matched: true,
        isOriginFrame: true,
        relativeLine: 5,
        method: c4,
      },
      {
        frameIndex: 1,
        rawLine: 'at com.acme.orders.service.OrderService.checkout(OrderService.java:27)',
        className: 'com.acme.orders.service.OrderService',
        methodName: 'checkout',
        fileName: 'OrderService.java',
        fileLine: 27,
        matched: true,
        isOriginFrame: false,
        relativeLine: 4,
        method: c2,
      },
      {
        frameIndex: 2,
        rawLine: 'at com.acme.orders.web.OrderController.createOrder(OrderController.java:21)',
        className: 'com.acme.orders.web.OrderController',
        methodName: 'createOrder',
        fileName: 'OrderController.java',
        fileLine: 21,
        matched: true,
        isOriginFrame: false,
        relativeLine: 4,
        method: c1,
      },
    ],
    edges: [
      { sourceMethodId: c1.id, relativeLine: 4, targetMethodId: c2.id },
      { sourceMethodId: c2.id, relativeLine: 4, targetMethodId: c4.id, isCrossService: true },
    ],
  };
}

export function getDemoGitRefs(): GitRefsResponse {
  return {
    isGitRepository: true,
    currentBranch: 'demo/cross-service-mesh',
    suggestedRefs: ['main', 'HEAD~1'],
  };
}

export function getDemoGitDiff(baseRef?: string): GitDiffResponse {
  const c2 = METHOD_DETAILS['com.acme.orders.service.OrderService#checkout(CreateOrderRequest)'];
  return {
    baseRef: baseRef || 'main',
    currentBranch: 'demo/cross-service-mesh',
    changedFileCount: 1,
    changedMethodCount: 1,
    changedMethods: [
      {
        methodId: c2.id,
        changeKind: 'MODIFIED',
        addedLineCount: 2,
        deletedLineCount: 1,
        addedRelativeLines: [4, 7],
        deletedHunks: [
          {
            afterRelativeLine: 3,
            lines: ['    PaymentResult payment = legacyPaymentClient.pay(order.id());'],
          },
        ],
        method: c2,
      },
    ],
    edges: [],
  };
}

export function analyzeDemoWithAi(request: AiAnalyzeRequest): AiAnalyzeResponse {
  return {
    mode: request.mode,
    provider: 'Local Synthesis (Demo Mode)',
    model: 'methodmesh-demo-static',
    usedExternalLlm: false,
    markdown: `### Resumo Arquitetural (Modo Demo)\n\n- **Fluxo Cross-Service:** \`OrderController#createOrder\` (Java) → \`OrderService#checkout\` → \`PaymentController#charge\` (Kotlin via **Feign HTTP**) + \`NotificationConsumer#onOrderCompleted\` (Kotlin via **Kafka** \`orders.completed\`).\n- **Ponto de Atenção Spring:** \`OrderService#checkout\` possui \`@Transactional\` envolvendo a chamada HTTP \`billingClient.charge(...)\` (\`HTTP_INSIDE_TRANSACTION\`). Considere mover a chamada de cobrança para fora da transação ou usar o padrão Outbox.`,
  };
}
