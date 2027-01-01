// COURIER MODEL
export enum OrderSetting {
  auto_accept = 'AUTO_ACCEPT',
  auto_reject = 'AUTO_REJECT',
  manual = 'MANUAL',
}

// ORDER MODEL
export enum OrderStatus {
  created = 'CREATED',
  accepted = 'ACCEPTED',
  dispatched = 'DISPATCHED',
  courier_arrived_at_pickup_location = 'COURIER_ARRIVED_AT_PICKUP_LOCATION',
  picked_up = 'PICKED_UP',
  // The server has both; the app shows them since a step can wait for signal (spec 0009).
  on_the_way = 'ON_THE_WAY',
  courier_arrived_at_dropoff_location = 'COURIER_ARRIVED_AT_DROPOFF_LOCATION',
  dropped_off = 'DROPPED_OFF',
  canceled = 'CANCELED',
}

// What a rider can report about a delivery (decision 66.11). The backend stores each
// report for the admin; OTHER is for a report with a written note.
export enum DeliveryIssueReason {
  WrongAddress = 'WRONG_ADDRESS',
  NoSignal = 'NO_SIGNAL',
  OrderHanded = 'ORDER_HANDED',
  FoodNotReady = 'FOOD_NOT_READY',
  Other = 'OTHER',
}
