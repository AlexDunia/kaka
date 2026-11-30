import { useLiveWorkspaceAttendees } from './liveAttendeesModel'
export { arrivalWords, channelNames, visitDate, visitSessions } from './attendeeFormat'
export function useWorkspaceAttendees(eventId, mode = 'paid') {
  return useLiveWorkspaceAttendees(eventId, mode)
}
