import AVFoundation
import Speech

/// Where the microphone's sound goes, on the audio thread.
///
/// With the microphone kept open between phrases, sound keeps coming while nothing is listening for it yet. The last moment of
/// it is held for the next phrase, so a first word said early isn't lost. What's heard during a reply is dropped, since most of
/// it is the reply.
final class MicFeed {
    private let lock = NSLock()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var held: [AVAudioPCMBuffer] = []
    private var heldFor: TimeInterval = 0
    private var holding = false
    private var holdFrom = Date.distantPast

    /// Enough for the start of a sentence, and too short to bring back the one before.
    private let most: TimeInterval = 1.5

    func take(_ buffer: AVAudioPCMBuffer) {
        lock.lock()
        defer { lock.unlock() }
        if let request { return request.append(buffer) }
        // The engine reuses its buffers, so what's kept has to be a copy.
        guard holding, Date() >= holdFrom, let copy = Self.copy(buffer) else { return }
        held.append(copy)
        heldFor += Self.length(copy)
        while heldFor > most, !held.isEmpty { heldFor -= Self.length(held.removeFirst()) }
    }

    /// From now on sound goes to this request, starting with what was held.
    func send(to request: SFSpeechAudioBufferRecognitionRequest) {
        lock.lock()
        defer { lock.unlock() }
        held.forEach(request.append)
        drop()
        self.request = request
    }

    /// Nobody is listening for the moment: hold the last of it, starting `after` seconds from now.
    func hold(after: TimeInterval = 0) {
        lock.lock()
        defer { lock.unlock() }
        request = nil
        drop()
        holding = true
        holdFrom = Date().addingTimeInterval(after)
    }

    /// Nobody is listening, and what's said now isn't meant for Figg.
    func ignore() {
        lock.lock()
        defer { lock.unlock() }
        request = nil
        drop()
    }

    private func drop() {
        held = []
        heldFor = 0
        holding = false
    }

    private static func length(_ b: AVAudioPCMBuffer) -> TimeInterval { Double(b.frameLength) / b.format.sampleRate }

    private static func copy(_ b: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
        guard let out = AVAudioPCMBuffer(pcmFormat: b.format, frameCapacity: b.frameLength) else { return nil }
        out.frameLength = b.frameLength
        let from = UnsafeMutableAudioBufferListPointer(b.mutableAudioBufferList)
        let to = UnsafeMutableAudioBufferListPointer(out.mutableAudioBufferList)
        for (a, z) in zip(from, to) {
            guard let src = a.mData, let dst = z.mData else { return nil }
            memcpy(dst, src, Int(min(a.mDataByteSize, z.mDataByteSize)))
        }
        return out
    }
}

/// The words that hush a reply. The same ones the page knows (`interpret` in cook-engine.ts).
enum StopWords {
    private static let all: [[String]] = [["stop"], ["quiet"], ["shush"], ["hush"], ["shut", "up"], ["never", "mind"], ["nevermind"]]
    static let hints = ["stop", "quiet", "shush", "hush", "shut up", "never mind"]

    static func words(_ text: String) -> [String] {
        text.lowercased().split { !$0.isLetter && $0 != "'" }.map(String.init)
    }

    /// Whether she said one. One that's also in the reply doesn't count, since the microphone hears the reply too.
    static func heard(in text: String, whileSaying reply: Set<String>) -> Bool {
        let said = words(text)
        return all.contains { stop in
            !stop.contains(where: reply.contains) && said.indices.contains { said[$0...].starts(with: stop) }
        }
    }
}
