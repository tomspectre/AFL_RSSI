import ExpoModulesCore
import NetworkExtension
import CoreLocation

public class WifiSignalModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WifiSignal")

    // Fetch current WiFi network info including signal strength
    AsyncFunction("getWifiInfo") { (promise: Promise) in
      if #available(iOS 14.0, *) {
        NEHotspotNetwork.fetchCurrent { network in
          if let network = network {
            // signalStrength is 0.0 to 1.0
            // Convert to approximate dBm: rssi ≈ (strength * 70) - 100
            let strength = network.signalStrength
            let rssiEstimate = (strength * 70.0) - 100.0

            let result: [String: Any] = [
              "ssid": network.ssid,
              "bssid": network.bssid,
              "signalStrength": strength,
              "rssi": Int(round(rssiEstimate)),
              "isSecure": network.isSecure,
              "available": true,
            ]
            promise.resolve(result)
          } else {
            // No network or missing entitlement
            promise.resolve([
              "available": false,
              "error": "No WiFi network found. Ensure location permission is granted and WiFi is connected.",
            ] as [String: Any])
          }
        }
      } else {
        promise.resolve([
          "available": false,
          "error": "Requires iOS 14 or later",
        ] as [String: Any])
      }
    }
  }
}
