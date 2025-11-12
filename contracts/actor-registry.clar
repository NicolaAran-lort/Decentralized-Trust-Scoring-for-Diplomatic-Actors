;; actor-registry.clar

(define-constant ERR-NOT-AUTHORIZED (err u1000))
(define-constant ERR-ACTOR-EXISTS (err u1001))
(define-constant ERR-INVALID-ID (err u1002))
(define-constant ERR-INVALID-NAME (err u1003))
(define-constant ERR-INVALID-SCORE (err u1004))
(define-constant ERR-INVALID-TYPE (err u1005))
(define-constant ERR-INVALID-LOCATION (err u1006))
(define-constant ERR-INVALID-VERIFICATION-LEVEL (err u1007))
(define-constant ERR-AUTHORITY-NOT-SET (err u1008))
(define-constant ERR-MAX-ACTORS-EXCEEDED (err u1009))
(define-constant ERR-INVALID-UPDATE-PARAM (err u1010))
(define-constant ERR-ACTOR-NOT-FOUND (err u1011))
(define-constant ERR-UPDATE-NOT-ALLOWED (err u1012))
(define-constant ERR-INVALID-REGISTRATION-FEE (err u1013))
(define-constant ERR-INVALID-MAX-SCORE-ADJUST (err u1014))
(define-constant ERR-INVALID-MIN-SCORE (err u1015))

(define-data-var next-actor-id uint u0)
(define-data-var max-actors uint u500)
(define-data-var registration-fee uint u500)
(define-data-var authority-contract (optional principal) none)
(define-data-var default-score uint u50)
(define-data-var max-score-adjust uint u20)
(define-data-var min-score uint u0)

(define-map actors
  { id: (string-ascii 32) }
  {
    name: (string-ascii 128),
    score: uint,
    registered-at: uint,
    actor-type: (string-ascii 32),
    location: (string-ascii 64),
    verification-level: uint,
    status: bool,
    creator: principal
  }
)

(define-map actors-by-name
  (string-ascii 128)
  (string-ascii 32)
)

(define-map actor-updates
  { id: (string-ascii 32) }
  {
    update-name: (string-ascii 128),
    update-location: (string-ascii 64),
    update-timestamp: uint,
    updater: principal
  }
)

(define-read-only (get-actor (id (string-ascii 32)))
  (map-get? actors { id: id })
)

(define-read-only (get-actor-updates (id (string-ascii 32)))
  (map-get? actor-updates { id: id })
)

(define-read-only (is-actor-registered (name (string-ascii 128)))
  (is-some (map-get? actors-by-name name))
)

(define-read-only (get-actor-count)
  (ok (var-get next-actor-id))
)

(define-read-only (check-actor-existence (name (string-ascii 128)))
  (ok (is-actor-registered name))
)

(define-private (validate-id (id (string-ascii 32)))
  (if (and (> (len id) u0) (<= (len id) u32))
      (ok true)
      (err ERR-INVALID-ID))
)

(define-private (validate-name (name (string-ascii 128)))
  (if (and (> (len name) u0) (<= (len name) u128))
      (ok true)
      (err ERR-INVALID-NAME))
)

(define-private (validate-score (score uint))
  (if (and (>= score (var-get min-score)) (<= score u100))
      (ok true)
      (err ERR-INVALID-SCORE))
)

(define-private (validate-actor-type (typ (string-ascii 32)))
  (if (or (is-eq typ "nation") (is-eq typ "ngo") (is-eq typ "ambassador") (is-eq typ "io"))
      (ok true)
      (err ERR-INVALID-TYPE))
)

(define-private (validate-location (loc (string-ascii 64)))
  (if (and (> (len loc) u0) (<= (len loc) u64))
      (ok true)
      (err ERR-INVALID-LOCATION))
)

(define-private (validate-verification-level (level uint))
  (if (<= level u3)
      (ok true)
      (err ERR-INVALID-VERIFICATION-LEVEL))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-SET))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-actors (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-SET))
    (var-set max-actors new-max)
    (ok true)
  )
)

(define-public (set-registration-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-REGISTRATION-FEE))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-SET))
    (var-set registration-fee new-fee)
    (ok true)
  )
)

(define-public (set-default-score (new-default uint))
  (begin
    (try! (validate-score new-default))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-SET))
    (var-set default-score new-default)
    (ok true)
  )
)

(define-public (set-max-score-adjust (new-max uint))
  (begin
    (asserts! (<= new-max u50) (err ERR-INVALID-MAX-SCORE-ADJUST))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-SET))
    (var-set max-score-adjust new-max)
    (ok true)
  )
)

(define-public (register-actor
  (id (string-ascii 32))
  (name (string-ascii 128))
  (actor-type (string-ascii 32))
  (location (string-ascii 64))
  (verification-level uint)
)
  (let (
        (next-id (var-get next-actor-id))
        (current-max (var-get max-actors))
        (authority (var-get authority-contract))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-ACTORS-EXCEEDED))
    (try! (validate-id id))
    (try! (validate-name name))
    (try! (validate-actor-type actor-type))
    (try! (validate-location location))
    (try! (validate-verification-level verification-level))
    (asserts! (is-none (map-get? actors { id: id })) (err ERR-ACTOR-EXISTS))
    (asserts! (is-none (map-get? actors-by-name name)) (err ERR-ACTOR-EXISTS))
    (asserts! (is-some authority) (err ERR-AUTHORITY-NOT-SET))
    (let ((authority-recipient (unwrap! authority (err ERR-AUTHORITY-NOT-SET))))
      (try! (stx-transfer? (var-get registration-fee) tx-sender authority-recipient))
    )
    (map-insert actors
      { id: id }
      {
        name: name,
        score: (var-get default-score),
        registered-at: block-height,
        actor-type: actor-type,
        location: location,
        verification-level: verification-level,
        status: true,
        creator: tx-sender
      }
    )
    (map-insert actors-by-name name id)
    (var-set next-actor-id (+ next-id u1))
    (print { event: "actor-registered", id: id })
    (ok id)
  )
)

(define-public (update-actor-profile
  (id (string-ascii 32))
  (update-name (string-ascii 128))
  (update-location (string-ascii 64))
)
  (let ((actor (map-get? actors { id: id })))
    (match actor
      a
        (begin
          (asserts! (is-eq (get creator a) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-name update-name))
          (try! (validate-location update-location))
          (let ((existing-name (map-get? actors-by-name update-name)))
            (match existing-name
              existing-id
                (asserts! (is-eq existing-id id) (err ERR-ACTOR-EXISTS))
              (begin true)
            )
          )
          (let ((old-name (get name a)))
            (if (is-eq old-name update-name)
                (ok true)
                (begin
                  (map-delete actors-by-name old-name)
                  (map-insert actors-by-name update-name id)
                  (ok true)
                )
            )
          )
          (map-set actors { id: id }
            {
              name: update-name,
              score: (get score a),
              registered-at: (get registered-at a),
              actor-type: (get actor-type a),
              location: update-location,
              verification-level: (get verification-level a),
              status: (get status a),
              creator: (get creator a)
            }
          )
          (map-insert actor-updates { id: id }
            {
              update-name: update-name,
              update-location: update-location,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "actor-updated", id: id })
          (ok true)
        )
      (err ERR-ACTOR-NOT-FOUND)
    )
  )
)

(define-public (adjust-actor-score
  (id (string-ascii 32))
  (adjustment int)
)
  (let ((actor (map-get? actors { id: id })))
    (match actor
      a
        (begin
          (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-SET))
          (asserts! (<= (to-uint (unwrap-panic (contract-call? .authority get-adjust-permission tx-sender))) u1) (err ERR-NOT-AUTHORIZED))
          (let (
                (current-score (get score a))
                (abs-adjust (if (< adjustment u0) (- u0 adjustment) adjustment))
                (new-score (+ current-score (to-uint adjustment)))
              )
            (asserts! (<= abs-adjust (var-get max-score-adjust)) (err ERR-INVALID-MAX-SCORE-ADJUST))
            (try! (validate-score new-score))
            (map-set actors { id: id }
              {
                name: (get name a),
                score: new-score,
                registered-at: (get registered-at a),
                actor-type: (get actor-type a),
                location: (get location a),
                verification-level: (get verification-level a),
                status: (get status a),
                creator: (get creator a)
              }
            )
            (print { event: "score-adjusted", id: id, adjustment: adjustment })
            (ok new-score)
          )
        )
      (err ERR-ACTOR-NOT-FOUND)
    )
  )
)

(define-public (deactivate-actor (id (string-ascii 32)))
  (let ((actor (map-get? actors { id: id })))
    (match actor
      a
        (begin
          (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-SET))
          (asserts! (<= (to-uint (unwrap-panic (contract-call? .authority get-deactivate-permission tx-sender))) u1) (err ERR-NOT-AUTHORIZED))
          (map-set actors { id: id }
            {
              name: (get name a),
              score: (get score a),
              registered-at: (get registered-at a),
              actor-type: (get actor-type a),
              location: (get location a),
              verification-level: (get verification-level a),
              status: false,
              creator: (get creator a)
            }
          )
          (print { event: "actor-deactivated", id: id })
          (ok true)
        )
      (err ERR-ACTOR-NOT-FOUND)
    )
  )
)