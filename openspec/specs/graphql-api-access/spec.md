# graphql-api-access Specification

## Purpose

Defines how the album-artwork app reaches the dmbk GraphQL API: through its own server, with its own client key, limited to the operations the app defines, so the key and arbitrary queries never pass through the browser.

## Requirements

### Requirement: Server-side access with the app's own key
The app SHALL reach the dmbk GraphQL API only from its server. It SHALL identify itself with its own client API key, sent in the `X-API-Key` header. The key SHALL be read from server-only configuration and SHALL NOT appear in any response, page, script or bundle sent to the browser.

#### Scenario: Browser request
- **WHEN** the editor needs LoRA data
- **THEN** the browser calls the app's own server, the server calls the dmbk GraphQL API with the key, and the browser never receives the key

#### Scenario: Key not in client bundle
- **WHEN** the production build's client assets are searched for the key value or the `X-API-Key` header name being set
- **THEN** neither is found

### Requirement: Only defined operations are forwarded
The app's server SHALL forward only the operations the app itself defines, identified by name, with their variables. A defined operation SHALL be read-only unless it is marked as a mutation, and every mutation SHALL require a signed-in session (see "Operations can require a signed-in session"). The server SHALL refuse any other operation, any raw query text supplied by the browser, and any mutation the app doesn't define, without calling the API. Variables SHALL be validated against the operation's own rules before forwarding.

#### Scenario: Known operation
- **WHEN** the browser requests a defined operation with valid variables
- **THEN** the server forwards it to the API and returns the API's data

#### Scenario: Unknown operation or raw query
- **WHEN** the browser sends an operation name the app doesn't define, or sends query text
- **THEN** the server responds with a client error and does not call the API

#### Scenario: Invalid variables
- **WHEN** the browser requests a defined mutation with a variable the operation doesn't allow
- **THEN** the server responds with a client error and does not call the API

### Requirement: Configurable endpoint
The API endpoint SHALL default to production (`https://graphql.dmbk.network/graphql`) and SHALL be overridable through server configuration, so a local run can point at a local API.

#### Scenario: Override for local development
- **WHEN** the endpoint is configured to a local API URL
- **THEN** all forwarded operations go to that URL

### Requirement: Failure handling
When the key is missing, the API cannot be reached, the API refuses the key, or the API returns GraphQL errors, the server SHALL respond with an error status and a short message that contains no key, no upstream response body beyond the error message, and no stack trace. A missing key SHALL be reported as a configuration error, distinct from an upstream failure.

#### Scenario: Key not configured
- **WHEN** a defined operation is requested and no key is configured
- **THEN** the server responds with a configuration error and does not call the API

#### Scenario: Upstream failure
- **WHEN** the API is unreachable, times out, or rejects the key
- **THEN** the server responds with an upstream error status and a generic message, and the editor shows its error state

### Requirement: Viewer session forwarded with defined operations
When a request to the app's server carries a session, the server SHALL forward that session to the dmbk GraphQL API with the operation, alongside the app's own key. The browser SHALL never receive or send the session token itself. A request without a session SHALL be forwarded anonymously, as before. A session the API doesn't recognise SHALL NOT make a public operation fail: the operation SHALL return the same data an anonymous request gets.

#### Scenario: Signed-in request
- **WHEN** a signed-in person's editor requests a defined operation
- **THEN** the server forwards it with the app's key and the viewer's session, and the API answers as that viewer

#### Scenario: Signed-out request
- **WHEN** a signed-out person's editor requests a defined operation
- **THEN** the server forwards it with the app's key only, and public data loads as it did before this change

#### Scenario: Stale session on a public operation
- **WHEN** a request carries a session that has expired or been revoked, for a public operation such as listing LoRAs
- **THEN** the operation returns the public data, not an error

### Requirement: Operations can require an admin
An operation the app defines MAY be marked as requiring a signed-in admin. For such an operation, the app's server SHALL check the request's session itself before calling the API:
- With no session, or one the API doesn't recognise, the server SHALL refuse the request as unauthenticated.
- With a session whose account isn't an admin, the server SHALL refuse it as forbidden.

In either case the API SHALL NOT be called. This check SHALL apply even when the API itself would answer the operation for anyone. Operations that aren't marked SHALL behave as before.

#### Scenario: Signed out
- **WHEN** a request without a session asks for an admin-only operation
- **THEN** the server responds unauthenticated and doesn't call the API

#### Scenario: Not an admin
- **WHEN** a signed-in person who isn't an admin asks for an admin-only operation
- **THEN** the server responds forbidden and doesn't call the API

#### Scenario: Admin
- **WHEN** an admin asks for an admin-only operation
- **THEN** the server forwards it with the admin's session and returns the result

#### Scenario: Public operations unchanged
- **WHEN** a signed-out person asks for a public operation such as listing LoRAs
- **THEN** it's forwarded and answered as before

### Requirement: Operations can require a signed-in session
An operation the app defines MAY be marked as requiring a signed-in account (not necessarily an admin). For such an operation, the app's server SHALL check the request's session itself before calling the API, and with no session, or one the API doesn't recognise, SHALL refuse the request as unauthenticated without calling the API. The API SHALL still decide what that account may read or change, and its refusals SHALL be passed on as forbidden or not found, with no upstream detail. Every operation that saves, renames or deletes a composition SHALL be marked this way.

#### Scenario: Signed out
- **WHEN** a request without a session asks to save a composition
- **THEN** the server responds unauthenticated and doesn't call the API

#### Scenario: Signed in
- **WHEN** a signed-in person who isn't an admin saves a composition
- **THEN** the server forwards it with the app's key and their session

#### Scenario: Not the owner
- **WHEN** a signed-in person asks to delete a composition another account owns
- **THEN** the API refuses it, and the server responds not found without saying whose it is
