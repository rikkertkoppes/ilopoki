import Image from 'next/image';

import styles from './WorkflowGuide.module.css';

type WorkflowGuideProps = {
    id: string;
    number: string;
    title: string;
    description: string;
    screenshot: string;
    alt: string;
    caption: string;
    steps: { title: string; text: string }[];
};

export function WorkflowGuide({
    id,
    number,
    title,
    description,
    screenshot,
    alt,
    caption,
    steps,
}: WorkflowGuideProps) {
    return (
        <section
            id={id}
            className={styles.guide}
            aria-labelledby={`${id}-title`}
        >
            <div className={styles.heading}>
                <span className={styles.number}>{number}</span>
                <div>
                    <h2 id={`${id}-title`}>{title}</h2>
                    <p>{description}</p>
                </div>
            </div>
            <figure className={styles.figure}>
                <a
                    href={screenshot}
                    aria-label={`View full-size ${title.toLowerCase()} screenshot`}
                >
                    <Image
                        src={screenshot}
                        alt={alt}
                        width={1280}
                        height={800}
                        sizes="(max-width: 760px) 100vw, 1100px"
                    />
                </a>
                <figcaption>{caption}</figcaption>
            </figure>
            <ol className={styles.steps}>
                {steps.map((step) => (
                    <li key={step.title}>
                        <h3>{step.title}</h3>
                        <p>{step.text}</p>
                    </li>
                ))}
            </ol>
        </section>
    );
}
