import { NavigationProp, RouteProp } from '@react-navigation/native';
import { MainStackParamList } from './main/types';
import { Note, NoteStop, UserStatus } from '@app/types/types';

export enum RootScreen {
  Loading = 'Loading',
  // The logged out screens: the co-op's login and the reset by email (row 17).
  Auth = 'Auth',
  Main = 'Main',
  UserStatusModal = 'UserStatusModal',
  // Spec 0084: the status choices, opened from Home's bar.
  StatusSheet = 'StatusSheet',
  AddNoteModal = 'AddNoteModal',
  DeleteNoteModal = 'DeleteNoteModal',
  DatePickerScreen = 'DatePickerScreen',
  // The rider's SOS (spec 0022): a root screen, so it survives any navigation.
  Sos = 'Sos',
}

export type RootStackParamList = {
  Loading: undefined;
  Sos: undefined;
  StatusSheet: undefined;
  Auth: undefined;
  Main: undefined;
  // Row 237: only data here; what the confirm runs is set with setStatusConfirm (modalCallbacks.ts).
  UserStatusModal: {
    status: UserStatus;
  };
  // Spec 0053: a new note on one stop of a job the rider holds, or an edit of the rider's own note.
  // The screen sends it itself (with the personal data warning) and goes back once it is saved.
  AddNoteModal: {
    deliveryId?: string;
    stop?: NoteStop;
    noteToEdit?: Note;
  };
  // Row 237: what Delete runs is set with setNoteDeleted (modalCallbacks.ts).
  DeleteNoteModal: {
    note: Note;
  };
  DatePickerScreen: {
    startOrEndShift: 'start' | 'end';
    day:
      | 'Monday'
      | 'Tuesday'
      | 'Wednesday'
      | 'Thursday'
      | 'Friday'
      | 'Saturday'
      | 'Sunday';
    onSelect: (
      date: Date,
      shift: 'start' | 'end',
      day:
        | 'Monday'
        | 'Tuesday'
        | 'Wednesday'
        | 'Thursday'
        | 'Friday'
        | 'Saturday'
        | 'Sunday',
    ) => void;
  };
};

export type RootNavigationProp = NavigationProp<
  RootStackParamList & MainStackParamList
>;

export type RootRouteProp<T extends RootScreen> = RouteProp<
  RootStackParamList,
  T
>;

export type RootScreenProp<T extends RootScreen> = {
  navigation: RootNavigationProp;
  route: RootRouteProp<T>;
};
