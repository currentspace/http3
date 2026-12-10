// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "HTTP3Fixture",
    platforms: [.iOS(.v15), .macOS(.v12)],
    targets: [.testTarget(name: "HTTP3ProtocolTests", path: "Tests")]
)
