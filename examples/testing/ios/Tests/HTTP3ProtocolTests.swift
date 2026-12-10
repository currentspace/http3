import Foundation
import XCTest

private struct ProtocolReply: Decodable {
    let httpVersion: String
}

private final class MetricsDelegate: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    let expected: String
    let collected: XCTestExpectation

    init(expected: String, collected: XCTestExpectation) {
        self.expected = expected
        self.collected = collected
    }

    func urlSession(_ session: URLSession, task: URLSessionTask,
                    didFinishCollecting metrics: URLSessionTaskMetrics) {
        let transaction = metrics.transactionMetrics.last {
            $0.resourceFetchType == .networkLoad && $0.request.url == task.originalRequest?.url
        }
        XCTAssertEqual(transaction?.networkProtocolName, expected)
        collected.fulfill()
    }
}

final class HTTP3ProtocolTests: XCTestCase {
    func testHTTP3() async throws {
        try await check(port: 8443, protocolName: "h3", serverVersion: "3.0")
    }

    func testHTTP2Fallback() async throws {
        try await check(port: 8444, protocolName: "h2", serverVersion: "2.0")
    }

    private func check(port: Int, protocolName: String, serverVersion: String) async throws {
        let url = try XCTUnwrap(URL(string: "https://localhost:\(port)/protocol"))
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.assumesHTTP3Capable = true
        let session = URLSession(configuration: .ephemeral)
        defer { session.invalidateAndCancel() }
        let collected = expectation(description: "network metrics for \(url)")
        let delegate = MetricsDelegate(expected: protocolName, collected: collected)
        let (data, response) = try await session.data(for: request, delegate: delegate)
        XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 200)
        XCTAssertEqual(try JSONDecoder().decode(ProtocolReply.self, from: data).httpVersion, serverVersion)
        await fulfillment(of: [collected], timeout: 5)
    }
}
