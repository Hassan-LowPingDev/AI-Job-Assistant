from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer
)
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.colors import HexColor
from reportlab.lib.units import inch

styles = getSampleStyleSheet()

title_style = styles["Heading1"]
title_style.alignment = TA_CENTER
title_style.textColor = HexColor("#003366")

heading_style = styles["Heading2"]
heading_style.textColor = HexColor("#003366")

normal_style = styles["BodyText"]


def generate_resume_pdf(resume_data, output_path="resume.pdf"):
    """
    resume_data example:

    {
        "name": "...",
        "headline": "...",
        "summary": "...",
        "skills": [...],
        "experience": " ",
        "projects":[
            {
                "title":"...",
                "description":"..."
            }
        ],
        "education":[
            {
                "degree":"...",
                "institute":"...",
                "year":"..."
            }
        ]
    }
    """

    doc = SimpleDocTemplate(
        output_path,
        rightMargin=0.5 * inch,
        leftMargin=0.5 * inch,
        topMargin=0.5 * inch,
        bottomMargin=0.5 * inch
    )

    story = []

    # ===========================
    # NAME
    # ===========================

    story.append(Paragraph(resume_data["name"], title_style))

    if resume_data.get("headline"):
        story.append(
            Paragraph(
                f"<b>{resume_data['headline']}</b>",
                normal_style
            )
        )

    story.append(Spacer(1, 12))

    # ===========================
    # SUMMARY
    # ===========================

    story.append(Paragraph("Professional Summary", heading_style))
    story.append(
        Paragraph(
            resume_data["summary"],
            normal_style
        )
    )

    story.append(Spacer(1, 10))

    # ===========================
    # SKILLS
    # ===========================

    story.append(Paragraph("Skills", heading_style))

    skills = ", ".join(resume_data["skills"])

    story.append(
        Paragraph(skills, normal_style)
    )

    story.append(Spacer(1, 10))

    # ===========================
    # EXPERIENCE
    # ===========================

    if resume_data.get("experience", 0) > 0:
        story.append(Paragraph("Experience", heading_style))
        story.append(
            Paragraph(
                f"Professional Experience: {resume_data['experience']} Years",
                normal_style
            )
        )
        story.append(Spacer(1, 10))

    # ===========================
    # PROJECTS
    # ===========================

    if resume_data.get("projects"):

        story.append(
            Paragraph("Projects", heading_style)
        )

        for project in resume_data["projects"]:

            story.append(
                Paragraph(
                    f"<b>{project['title']}</b>",
                    normal_style
                )
            )

            story.append(
                Paragraph(
                    project["description"],
                    normal_style
                )
            )

            story.append(Spacer(1, 6))

    # ===========================
    # EDUCATION
    # ===========================

    if resume_data.get("education"):

        story.append(
            Paragraph("Education", heading_style)
        )

        for edu in resume_data["education"]:

            story.append(
                Paragraph(
                    f"{edu['degree']} - {edu['institute']} ({edu['year']})",
                    normal_style
                )
            )

    doc.build(story)

    return output_path