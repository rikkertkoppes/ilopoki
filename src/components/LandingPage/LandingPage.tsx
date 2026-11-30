import Link from 'next/link';

import { WorkflowGuide } from '@/components/WorkflowGuide/WorkflowGuide';

import styles from './LandingPage.module.css';

export function LandingPage() {
    return (
        <div className={styles.page}>
            <header className={styles.header}>
                <Link href="/" className={styles.brand}>
                    ilo poki
                </Link>
                <nav aria-label="Main navigation">
                    <a href="#get-started">Get started</a>
                    <Link href="/app" className={styles.button}>
                        Open studio <span aria-hidden="true">↗</span>
                    </Link>
                </nav>
            </header>
            <main>
                <section className={styles.hero}>
                    <p className={styles.eyebrow}>A little studio for shapes</p>
                    <h1>
                        From a simple curve
                        <br />
                        to a form of your own.
                    </h1>
                    <p className={styles.intro}>
                        Design vases, explore parametric shapes, and prepare
                        slip-casting molds in your browser. Change a curve or a
                        dimension and watch your idea take shape in 3D.
                    </p>
                    <div className={styles.links}>
                        <Link href="/app" className={styles.button}>
                            Start designing <span aria-hidden="true">↗</span>
                        </Link>
                        <a href="#get-started">
                            See how it works <span aria-hidden="true">↓</span>
                        </a>
                    </div>
                    <p className={styles.note}>
                        Built with AI. Free to use. No account needed.
                    </p>
                </section>
                <section
                    id="get-started"
                    className={styles.start}
                    aria-labelledby="start-title"
                >
                    <div>
                        <p className={styles.eyebrow}>Get started</p>
                        <h2 id="start-title">Two ways to find your form.</h2>
                    </div>
                    <div>
                        <p>
                            Open the studio to explore the example vase. Select
                            an object in the tree to edit its parameters; use
                            the + button to add curves and operations.
                            Dimensions are in millimeters.
                        </p>
                        <div className={styles.links}>
                            <a href="#loft">01 · Loft through profiles ↓</a>
                            <a href="#lathe">02 · Shape with a lathe ↓</a>
                        </div>
                    </div>
                </section>
                <WorkflowGuide
                    id="loft"
                    number="01"
                    title="Loft through profiles"
                    description="Stack curves at different heights, then connect them into a surface. A simple way to shape a vase’s foot, belly, shoulder, and rim."
                    screenshot="/screenshots/loftFlow.png"
                    alt="Loft vase in the editor with its circle profiles in the object tree and surface parameters beside the 3D view."
                    caption="The built-in vase uses six circular profiles. Select a circle to change the silhouette at that height. Click the screenshot to enlarge it."
                    steps={[
                        {
                            title: 'Start with the example',
                            text: 'Open the studio and expand Loft 01 in the object tree. Select one of its circles. Change Radius to widen or narrow that part of the vase, and Translation Z to move it up or down.',
                        },
                        {
                            title: 'Build your own stack',
                            text: 'For a fresh shape, use the project menu → New project. Add circles with +, give them different radii and Z heights, then select them together with Ctrl/⌘-click (or Select on mobile). Choose + → Loft. Keep the tree order from bottom to top.',
                        },
                        {
                            title: 'Finish the surface',
                            text: 'Select the loft and choose Smooth or Linear interpolation. Enable Close bottom and set Wall thickness for a hollow vessel. Use Fit model to frame it, then orbit to inspect your shape.',
                        },
                    ]}
                />
                <WorkflowGuide
                    id="lathe"
                    number="02"
                    title="Shape with a lathe"
                    description="Combine a section around the circumference with a profile that controls radius and height. Try this rounded ring form to learn how the two curves work together."
                    screenshot="/screenshots/latheFlow.png"
                    alt="Lathe ring form in the editor, showing a circle section, ellipse profile, and reference radius of 30 millimeters."
                    caption="A 30 mm circle and a rotated ellipse make this closed ring surface. Its two child curves stay editable in the object tree."
                    steps={[
                        {
                            title: 'Add a circular section',
                            text: 'Use + → Circle and leave Radius at 30 mm. This is the section around the circumference. Hide any existing loft with its eye button so you can focus on the new form.',
                        },
                        {
                            title: 'Make the axial profile',
                            text: 'Add an Ellipse. Set X radius to 15 mm and Y radius to 45 mm. Set Rotation X to 90°, Translation X to 45 mm, and Translation Z to 45 mm. This places the ellipse upright, offset from the axis.',
                        },
                        {
                            title: 'Combine the two curves',
                            text: 'Select the circle first, then Ctrl/⌘-click the ellipse (use Select on mobile). Choose + → Lathe and set Reference radius to 30 mm. Click Fit model. Edit either child curve to explore new proportions.',
                        },
                    ]}
                />
                <section
                    className={styles.finish}
                    aria-labelledby="finish-title"
                >
                    <div>
                        <p className={styles.eyebrow}>Keep experimenting</p>
                        <h2 id="finish-title">Save your idea. Make it real.</h2>
                        <p>
                            Use the project menu → Save project to keep an
                            editable JSON file, and Open project to return to it
                            later. Export project prepares your output files.
                            For slip casting, select a surface and choose + →
                            Slip casting molds… to explore plaster molds and
                            printable forms.
                        </p>
                    </div>
                    <Link href="/app" className={styles.button}>
                        Open the studio ↗
                    </Link>
                </section>
            </main>
            <footer className={styles.footer}>
                <div>
                    <strong>Made with curiosity, and AI.</strong>
                    <p>
                        ilo poki is an AI-generated app, made freely available
                        for you to use. If it helps bring an idea to life, you
                        can support Rikkert with a coffee.
                    </p>
                </div>
                <a
                    href="https://buymeacoffee.com/rikkertkoppes"
                    className={styles.coffee}
                >
                    Buy me a coffee <span aria-hidden="true">↗</span>
                </a>
            </footer>
        </div>
    );
}
