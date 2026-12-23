# TC26 Pair

**Shipovnik · Hypericum · Streebog**

An interactive browser lab for two TC26 post-quantum signature proposals: the
code-based Shipovnik scheme and the stateless hash-based Hypericum scheme.

> **Not production cryptography.** This is a teaching demo. The full signers and
> verifiers are pinned QApp C reference implementations compiled to WebAssembly;
> the visible one-round Stern protocol and four-leaf Merkle tree are reduced,
> explicitly labeled teaching models. Both signers use published fixture keys and
> fresh browser randomness. Anyone with a copy can sign under those keys.

## What It Is

Shipovnik turns Stern's three-challenge identification protocol into a
non-interactive signature using Fiat-Shamir. Its security target is syndrome
decoding: the signer proves knowledge of a low-weight vector whose syndrome
equals a public value, without revealing that witness. The witness is not a
codeword — a codeword's syndrome is zero, and the public syndrome here is not.

Hypericum builds on SPHINCS+ and SPHINCS+C, with FORS+C trees, WOTS+C chains,
and an XMSS hypertree. Its [designers’ paper](https://doi.org/10.1007/s11416-024-00520-6)
describes address compression and parameter choices alongside the hash
instantiation. The pinned
`m_128_20` implementation uses Streebog-256 in tree and chain hash roles and
Streebog-512 for message hashing. The demo imports the same `@li0ard/streebog`
package as the related World Hashes lab for its inspectable hash slots, while
the complete signer and verifier execute QApp's bundled C implementation.

## Exhibits

1. **Shipovnik Stern round** — Seal three Streebog commitments, choose any of
   the three challenges, and recompute the two opened commitments. A
   witness-free transcript visibly answers two branches and is caught by the
   third. Enumerating the three outcomes gives an exact detection probability of
   `1/3` for this transcript under a single uniform challenge.
2. **Fiat-Shamir step** — Derive the challenge from the message and commitments
   with Streebog-512, replacing the interactive verifier question.
3. **Shipovnik reference path** — Verify the deterministic zero-entropy QApp
   fixture, sign a chosen message with browser entropy, and flip one response
   byte so the real verifier rejects it.
4. **Hypericum hash slots** — Inspect every input and Streebog-256 output in a
   computed four-leaf Merkle slice, beside the full `m_128_20` FORS+C, WOTS+C,
   and two-layer XMSS structure.
5. **Hypericum reference path** — Verify QApp's published deterministic
   `output_m_128_20.txt` example, whose signed message includes a trailing zero byte.
   The student message uses exactly its UTF-8 bytes. Optionally run the portable signer in
   a worker, and alter one signature byte to exercise rejection.
6. **The Mirror** — Compare Hypericum with SLH-DSA and show a logarithmic size
   chart for SLH-DSA-SHA2-128s, Hypericum, and Shipovnik.

## When to Use It

- Use it to study how the same hash-signature architecture can be instantiated
  with a national hash primitive.
- Use it to inspect Stern's commit/challenge/respond structure and its
  cut-and-choose soundness before looking at the full signature encoding.
- Use it to test the pinned QApp reference artifacts in a browser environment.
- Do **not** use it to protect production keys or messages. The WebAssembly
  ports prioritize faithful, inspectable execution rather than constant-time
  behavior, memory zeroization, or deployment hardening.
- Do **not** read the reduced teaching tree or one Stern round as the complete
  security construction; the page labels both boundaries explicitly.

## Live Demo

**[systemslibrarian.github.io/crypto-lab-tc26-pair](https://systemslibrarian.github.io/crypto-lab-tc26-pair/)**

Open Stern branches, measure a cheating prover's detection probability, inspect
executed Streebog slots, verify both pinned reference signatures, and make both
real verifiers reject changed signatures.

## What Can Go Wrong

- **Large signatures** — the deterministic Shipovnik fixture is 805,868 bytes;
  its API reserves a 1,072,662-byte maximum. Correct verification does not make
  that bandwidth cost disappear.
- **Shipovnik reference security** — Fireblocks reported practical signature
  forgery in both published Shipovnik reference implementations on September
  28, 2026. A passing sample shows that the verifier accepts that sample. The
  repeated-round probability applies only to the teaching model with two
  answerable branches and independent uniform challenges. See the
  [Shipovnik security summary](https://quantumalliance.foundation/registry/algorithms/shipovnik/).
- **Slow portable signing** — measured cold/warm Hypericum `m_128_20` WASM
  fixture runs took 11–83 seconds on the development machine. Signing runs in a
  worker and never substitutes a fake signature while waiting.
- **Hash assumptions remain hash assumptions** — Hypericum's green verifier
  does not provide security beyond its hash functions, parameters, and complete
  construction.
- **Endianness drift** — Streebog-256 and Streebog-512 byte order is pinned by
  GOST vectors, the QApp fixture digests, and cross-lab package consistency.
- **Reduced-model confusion** — the visible Merkle slice and one Stern round
  execute real operations but deliberately use small dimensions for inspection.

## Real-World Usage

Russia’s [Technical Committee 26](https://tc26.ru/en/about/) develops cryptography
standards and supports the national standardization body. Shipovnik and Hypericum
are post-quantum signature proposals developed by Kryptonite/QApp and published
with open BSD-2-Clause C reference implementations. This lab presents that
provenance neutrally and makes no claim that either proposal is superior to a
NIST-standardized scheme.

## How to Run Locally

```bash
npm install
npm run dev
```

The checked-in WebAssembly files are reproducible from pinned upstream commits:

```bash
brew install cmake emscripten   # macOS, once
npm run wasm:build
npm run fixtures:generate
```

No backend or environment variables are required.

## Build & Verify

The production type-check uses the native TypeScript 7 compiler. Streebog
currently declares a TypeScript 5.9 JavaScript-API peer, so that API stays
installed side-by-side; `npm run check:typescript` guards both identities and
strict native-compiler rejection controls without bypassing peer validation.

- **26 unit tests** cover GOST known-answer vectors, all three Stern branches,
  the uniformity of the Stern blinding permutation's own draws,
  computed soundness behavior, Fiat-Shamir determinism, Hypericum tree wiring,
  fixture integrity, full QApp sign/verify paths, and tamper rejection.
- **Four pinned reference checks** cover Streebog-256, Streebog-512, Hypericum
  `m_128_20`, and Shipovnik's documented deterministic entropy path. Fixture
  provenance and SHA-256 fingerprints live in
  [`public/fixtures/manifest.json`](public/fixtures/manifest.json).
- **Three browser tests** independently recompute the displayed tree and
  soundness claims, exercise both real verifier failure paths, enforce stale
  verdict retirement, and scan reachable desktop/mobile states for zero WCAG
  2.1 A/AA violations plus arithmetic text and non-text contrast.
- The WebAssembly builds pin
  [`QAPP-tech/hypericum_tc26`](https://github.com/QAPP-tech/hypericum_tc26) at
  `f3f2540` and
  [`QAPP-tech/shipovnik_tc26`](https://github.com/QAPP-tech/shipovnik_tc26) at
  `a9139ef`. BSD-2 attribution is preserved in
  [`public/THIRD_PARTY_NOTICES.txt`](public/THIRD_PARTY_NOTICES.txt).

```bash
npm test
npm run build
npm run test:a11y
```

## Performance

On the development machine, Shipovnik signs and verifies its 806 KB fixture in
about 200 ms per operation. Cold and warm runs of the complete portable
Hypericum fixture path measured 11–83 seconds. Browser timings vary; all
expensive work runs in workers so interaction remains responsive.

### Rebuild evidence

`python3 scripts/check-wasm-provenance.py --check` checks fingerprints only.
`--rebuild` compiles both pinned upstream revisions and compares the results
with those fingerprints. Its report separates the manifest-selected CI compiler
from the tools actually found on PATH; a fingerprint-only run records no build
compiler.

The [2026-10-09 Mac rebuild report](audits/rebuild-2026-10-09/report.json) and
[fresh Hypericum](audits/rebuild-2026-10-09/hypericum.log) /
[Shipovnik build logs](audits/rebuild-2026-10-09/shipovnik.log) record two
byte-identical source builds with Homebrew Emscripten 6.0.10-git on macOS arm64,
CMake 4.4.3 and the pinned C sources plus tracked native wrappers. No generated
binary changed. This establishes correspondence in that observed environment;
it does not identify the original compiler or assert cryptographic assurance.
The earlier CI build with selected Emscripten 4.0.23 produced different bytes
for both artifacts; that separate environment remains unreproduced.

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Stern identification construction.** Jacques Stern. A new identification scheme based on syndrome decoding. Advances in Cryptology — CRYPTO’ 93, 1994, pp. 13-21. [doi:10.1007/3-540-48329-2_2](https://doi.org/10.1007/3-540-48329-2_2). Original identification-protocol reference for the Shipovnik round lesson; the later signature proposal is a separate construction.
- **Original Fiat–Shamir approach.** Amos Fiat, Adi Shamir. How To Prove Yourself: Practical Solutions to Identification and Signature Problems. Advances in Cryptology — CRYPTO ’86, LNCS 263, pp. 186–194, 1987. [doi:10.1007/3-540-47721-7_12](https://doi.org/10.1007/3-540-47721-7_12). The original Fiat–Shamir approach grounds the identification-to-signature step illustrated for Shipovnik’s Stern-protocol lineage. The complete proposal separately fixes repetitions, encodings and its proof assumptions.
- **Information-set decoding attack (BJMM).** Anja Becker, Antoine Joux, Alexander May, Alexander Meurer. Decoding Random Binary Linear Codes in 2^(n/20): How 1 + 1 = 0 Improves Information Set Decoding. Advances in Cryptology — EUROCRYPT 2012, pp. 520–536, 2012. [doi:10.1007/978-3-642-29011-4_31](https://doi.org/10.1007/978-3-642-29011-4_31). Improves information-set decoding for random binary linear codes, the generic attack on syndrome decoding: finding a low-weight vector with a given syndrome is what recovering a Shipovnik signing key would take, a search the n = 12 teaching round keeps small enough to inspect.
- **Hypericum construction paper.** Oleg Turchenko, Sergey Grebnev. Hypericum: a post-quantum digital signature for standardization in Russia. Journal of Computer Virology and Hacking Techniques, 2024, pp. 455-483. [doi:10.1007/s11416-024-00520-6](https://doi.org/10.1007/s11416-024-00520-6). Published design reference already named by the lab; it does not identify every later proposal or implementation version.
- **Streebog hash specification.** V. Dolmatov (editor), A. Degtyarev. GOST R 34.11-2012: Hash Function. RFC 6986, 2013. [doi:10.17487/RFC6986](https://doi.org/10.17487/RFC6986). Informational RFC documenting the hash function used by the lesson.
- **Preimage cryptanalysis of reduced-round Streebog.** Jialiang Hua, Xiaoyang Dong, Siwei Sun, Zhiyu Zhang, Lei Hu, Xiaoyun Wang. Improved MITM Cryptanalysis on Streebog. IACR Transactions on Symmetric Cryptology, 2022(2), pp. 63–91, 2022. [doi:10.46586/tosc.v2022.i2.63-91](https://doi.org/10.46586/tosc.v2022.i2.63-91). Meet-in-the-middle preimage attacks on reduced-round Streebog, reaching 7.5 rounds of the Streebog-256 compression function and 8.5 rounds of Streebog-512, not the full 12-round hash the lab runs; they test the hash assumption that Hypericum’s Streebog-256 chains and trees rest on.
- **SLH-DSA comparison standard.** National Institute of Standards and Technology (US). Stateless Hash-Based Digital Signature Standard. FIPS 205, NIST, 2024. [doi:10.6028/NIST.FIPS.205](https://doi.org/10.6028/NIST.FIPS.205). The defining SLH-DSA standard for the existing Hypericum-versus-SLH-DSA comparison. Hypericum’s Streebog-based formats and construction remain distinct; this reference does not make its implementation SLH-DSA-conformant.
- **Hash-instantiation attack on SPHINCS+.** Ray Perlner, John Kelsey, David Cooper. Breaking Category Five SPHINCS+ with SHA-256. Post-Quantum Cryptography (PQCrypto 2022), pp. 501–522, 2022. [doi:10.1007/978-3-031-17234-2_23](https://doi.org/10.1007/978-3-031-17234-2_23). An attack on SPHINCS+ at its highest security category when it is instantiated with SHA-256: the same tree framework can lose security through its choice of hash, the step where Hypericum substitutes Streebog and where The Mirror sets it beside SLH-DSA.

<!-- END GENERATED FURTHER READING -->

The page and this list share `src/reading.json`. Run `npm run reading:write` in the application directory after editing it; the build runs `npm run reading:check`. [The verification record](docs/doi-verification.json) records bibliographic metadata and editions. Existing cryptographic code and dated research claims are unchanged.

## Related demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [SPHINCS+ Ledger](https://systemslibrarian.github.io/crypto-lab-sphincs-ledger/)
- [World Hashes](https://systemslibrarian.github.io/crypto-lab-world-hashes/)
- [KpqC Pair](https://systemslibrarian.github.io/crypto-lab-kpqc-pair/)
- [Syndrome Drain](https://systemslibrarian.github.io/crypto-lab-syndrome-drain/)

<!-- END GENERATED RELATED DEMOS -->

---

*One of the browser demos in the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
