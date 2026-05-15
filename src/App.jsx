
// import ASCIIImage from "./components/Asciiimage";
import SceneManager from "./components/Scenemanager";


export default function App() {


return (  
  
  <div>
    {/* <EffectScene /> */}
    {/* <ASCIIImage imageSrc="/assets/Photos/me-tp.png" enableWaves asciiFontSize={5} /> */}
    <SceneManager imageSrc="/assets/Photos/me-tp.png" planeBaseHeight={20} enableWaves asciiFontSize={5} bgThreshold={1.0} />
  </div>
);
 }
