# CityPulse Database Documentation (Firebase Firestore)

The formal intermediate schema lives in [`firebase-blueprint.json`](../firebase-blueprint.json) and is enforced on the server by [`firestore.rules`](../firestore.rules).

## Collections

### 1. `users/{userId}` (Private PII Isolated)
Stores user profile, role, primary Pune locality, saved commute locations (max 5), and notification preferences.
- **Fields**: `userId`, `name`, `email`, `role` (`citizen | admin | organizer`), `city`, `area`, `savedLocations`, `notificationPrefs`, `createdAt`, `updatedAt`.
- **Security**: Only the owning user or an admin can `get` this document. Non-admins cannot alter their `role`.

### 2. `admins/{userId}`
Explicit registry of municipal administrator accounts (`userId`, `email`, `grantedBy`, `createdAt`).

### 3. `reports/{reportId}`
Civic problem reports submitted by citizens (e.g., `CP1024_8912`).
- **Fields**: `reportId`, `userId`, `reporterName`, `category`, `description`, `imageUrl`, `latitude`, `longitude`, `area`, `address`, `status` (`Reported | Assigned | In Progress | Resolved | Rejected`), `verified`, `isPublic`, `assignedTo`, `adminNotes`, `aiPredictedCategory`, `aiConfidence`, `aiModel`, `aiConfirmedByUser`, `createdAt`, `updatedAt`, `resolvedAt`.
- **Security**: Citizens can create reports only with `status == 'Reported'`, `verified == false`, and `userId == request.auth.uid`. Only admins can verify, assign, reject, or advance workflow status.

### 4. `events/{eventId}`
Local Pune events (`college`, `exhibition`, `sports`, `workshop`, `concert`, `festival`, `market`) with crowd predictions (`Low | Medium | High`, `crowdScore`, `venueTraffic`).
- **Security**: Organizers can create/edit/delete only their own events; admins can manage all listings.

### 5. `places/{placeId}`
Curated Pune fallback & admin-managed facilities (`Food`, `Healthcare`, `Parking`, `Shopping`, `Events`, `Emergency services`, `Public transport`, `ATMs`, `Repairs`).

### 6. `traffic/{trafficId}`
Monitored Pune arterial corridors (`corridor`, `area`, `trafficLevel`, `reason`, `expectedDuration`, `alternativeRoute`, `peakHours`, `predictedNextHour`, `dataSource`).

### 7. `notifications/{notificationId}`
User-scoped in-app notifications (`report_update`, `nearby_issue`, `nearby_event`, `traffic_alert`, `weather_alert`) readable and updatable only by `resource.data.userId == request.auth.uid`.

### 8. `predictions/{predictionId}`
Audit trail of AI image classifications (`prediction`, `confidence`, `modelName`, `relatedReportId`).

### 9. `alerts/{alertId}`
Active municipal advisories published by admins (`title`, `message`, `severity`, `area`, `active`).
