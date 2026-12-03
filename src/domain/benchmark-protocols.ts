/** 推荐可选的编程评测。首项同时作为初次打开和无效分享参数的默认值。 */
export const ROUTE_PROTOCOLS = [
    ["cursorbench-4-1", "CursorBench 4.1"],
    ["deepswe-v1-1", "DeepSWE v1.1"],
] as const;

export type RouteProtocolId = (typeof ROUTE_PROTOCOLS)[number][0];
export const DEFAULT_PROTOCOL_ID = ROUTE_PROTOCOLS[0][0];

export function validRouteProtocol(value: string | undefined): RouteProtocolId {
    return ROUTE_PROTOCOLS.find(([id]) => id === value)?.[0] ?? DEFAULT_PROTOCOL_ID;
}

export function protocolDisplayName(value: string | undefined) {
    return ROUTE_PROTOCOLS.find(([id]) => id === value)?.[1] ?? ROUTE_PROTOCOLS[0][1];
}
