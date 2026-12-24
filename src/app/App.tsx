import { useEffect } from 'react';
import { useEditorStore } from '../store/editorStore';
import { Toaster } from '../ui/Toast';
import { EditorLayout } from './layout/EditorLayout';
import { navigate, useRoute } from './routes';
import { Workbench } from './Workbench';

/** 应用壳：hash 路由（#/ 工作台、#/editor 编辑器）+ 全局 Toast + 离开前未保存提醒。 */
export function App() {
  const route = useRoute();
  const hasProject = useEditorStore((s) => s.projectFile !== null);

  useEffect(() => {
    if (route === 'editor' && !hasProject) navigate('workbench');
  }, [route, hasProject]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent): void => {
      if (useEditorStore.getState().dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const showEditor = route === 'editor' && hasProject;

  return (
    <>
      {showEditor ? <EditorLayout /> : <Workbench />}
      <Toaster />
    </>
  );
}