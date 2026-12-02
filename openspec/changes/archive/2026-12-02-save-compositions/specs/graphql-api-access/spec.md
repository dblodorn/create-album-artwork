# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
