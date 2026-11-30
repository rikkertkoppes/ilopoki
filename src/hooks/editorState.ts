import {
    type Command,
    type ProjectState,
    type ViewState,
    applyCommand,
    exampleProject,
} from '@/engine';

export interface EditorState {
    project: ProjectState;
    past: ProjectState[];
    future: ProjectState[];
    message: string;
    loaded: boolean;
    editing: ProjectState | null;
}
export type EditorAction =
    | { type: 'beginEdit' }
    | { type: 'endEdit' }
    | { type: 'command'; command: Command }
    | { type: 'replace'; project: ProjectState }
    | { type: 'load'; project: ProjectState }
    | { type: 'undo' }
    | { type: 'redo' }
    | { type: 'select'; id: number | null; multiple?: boolean }
    | { type: 'viewport'; viewport: ViewState }
    | { type: 'message'; message: string };

export function initialEditor(): EditorState {
    return {
        project: exampleProject(),
        past: [],
        future: [],
        message: '',
        loaded: false,
        editing: null,
    };
}

export function editorReducer(
    state: EditorState,
    action: EditorAction,
): EditorState {
    try {
        if (action.type === 'beginEdit')
            return { ...state, editing: state.editing ?? state.project };
        if (action.type === 'endEdit')
            return {
                ...state,
                editing: null,
                past:
                    state.editing && state.editing !== state.project
                        ? [...state.past.slice(-59), state.editing]
                        : state.past,
            };
        if (action.type === 'message')
            return { ...state, message: action.message };
        if (action.type === 'load')
            return { ...state, project: action.project, loaded: true };
        if (action.type === 'select') {
            const selection =
                action.id === null
                    ? []
                    : action.multiple
                      ? state.project.selection.includes(action.id)
                          ? state.project.selection.filter(
                                (id) => id !== action.id,
                            )
                          : [...state.project.selection, action.id]
                      : [action.id];
            return { ...state, project: { ...state.project, selection } };
        }
        if (action.type === 'viewport')
            return {
                ...state,
                project: { ...state.project, viewport: action.viewport },
            };
        if (action.type === 'undo') {
            const previous = state.past.at(-1);
            return previous
                ? {
                      ...state,
                      project: previous,
                      past: state.past.slice(0, -1),
                      future: [state.project, ...state.future],
                      message: '',
                  }
                : state;
        }
        if (action.type === 'redo') {
            const next = state.future[0];
            return next
                ? {
                      ...state,
                      project: next,
                      past: [...state.past, state.project],
                      future: state.future.slice(1),
                      message: '',
                  }
                : state;
        }
        const project =
            action.type === 'replace'
                ? action.project
                : applyCommand(state.project, action.command);
        return {
            ...state,
            project,
            past: state.editing
                ? state.past
                : [...state.past.slice(-59), state.project],
            future: [],
            message: '',
        };
    } catch (error) {
        return {
            ...state,
            message: error instanceof Error ? error.message : String(error),
        };
    }
}
